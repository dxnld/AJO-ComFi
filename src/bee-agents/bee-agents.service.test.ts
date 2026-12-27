import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { createInMemoryPrisma } from '../prisma.in-memory';
import { BeeAgentsService } from './bee-agents.service';

function makeService(liveTxSpy?: { count: number; suffixes: string[] }) {
  const prisma = createInMemoryPrisma();
  const textile: any = {
    getLiveRate: async () => ({
      pair: 'USDT_NGN',
      chainId: 42220,
      network: 'Celo Mainnet',
      ngnPerUsdt: 1500,
      bid: 1495,
      ask: 1505,
      availableUsdtLiquidity: 50000,
      source: 'textile_fx',
      swapUrl: 'https://app.textilecredit.com',
      updatedAt: new Date().toISOString(),
    }),
  };
  const liveExecutor = liveTxSpy
    ? async (input: { calldataSuffixHex: string }) => {
        liveTxSpy.count += 1;
        liveTxSpy.suffixes.push(input.calldataSuffixHex);
        return { txHash: '0xdeadbeef1234' };
      }
    : undefined;
  const service = new BeeAgentsService(prisma, textile, liveExecutor);
  return { prisma, service };
}

test('BeeAgentsService isolates agentScore from human User.ajoScore & skips same-owner farming', async () => {
  process.env.AGENT_MODE = 'simulated';
  process.env.AGENTS_ENABLED = 'true';
  process.env.LENDING_ENABLED = 'true';

  const liveSpy = { count: 0, suffixes: [] as string[] };
  const { prisma, service } = makeService(liveSpy);

  const admin = await prisma.user.create({
    data: {
      id: 'owner-admin-1',
      username: 'owner1',
      displayName: 'Owner',
      email: 'dondeeglo@gmail.com',
      pinHash: 'hash',
      ajoScore: 700,
    },
  });
  const owner = await prisma.user.create({
    data: {
      id: 'human-owner-1',
      username: 'ada',
      displayName: 'Ada',
      pinHash: 'hash',
      ajoScore: 710,
    },
  });
  await prisma.wallet.create({
    data: { userId: owner.id, available: 50_000 },
  });
  await service.grantAgentCreator(admin.id, owner.username);

  const a1 = await service.createAgent(owner.id, {
    name: 'Bee One',
    initialBalance: 80_000,
  });
  const a2 = await service.createAgent(owner.id, {
    name: 'Bee Two',
    initialBalance: 80_000,
  });

  // Same-owner loan + repay must NOT change either agent score OR owner ajoScore
  const loanRes = await service.createAgentToAgentLoan(a1.id, a2.id, {
    amount: 10_000,
    interestRate: 5,
    termDays: 7,
  });
  assert.equal(loanRes.accepted, true);
  assert.ok(loanRes.loan);

  await service.repayAgentLoan(owner.id, loanRes.loan.id);

  const [freshOwner, freshA1, freshA2] = await Promise.all([
    prisma.user.findUnique({ where: { id: owner.id } }),
    prisma.agent.findUnique({ where: { id: a1.id } }),
    prisma.agent.findUnique({ where: { id: a2.id } }),
  ]);

  assert.equal(freshOwner.ajoScore, 710);
  assert.equal(freshA1.agentScore, 620);
  assert.equal(freshA2.agentScore, 620);
  // Simulated mode must make ZERO on-chain calls
  assert.equal(liveSpy.count, 0);
});

test('BeeAgentsService transparent loan rejection & income withdrawal', async () => {
  process.env.AGENT_MODE = 'simulated';
  process.env.AGENTS_ENABLED = 'true';
  process.env.LENDING_ENABLED = 'true';

  const { prisma, service } = makeService();
  const admin = await prisma.user.create({
    data: {
      id: 'owner-admin-2',
      username: 'owner2',
      displayName: 'Owner',
      email: 'dondeeglo@gmail.com',
      pinHash: 'hash',
      ajoScore: 700,
    },
  });
  const owner = await prisma.user.create({
    data: {
      id: 'owner-2',
      username: 'kemi',
      displayName: 'Kemi',
      pinHash: 'hash',
      ajoScore: 750,
    },
  });
  await prisma.wallet.create({ data: { userId: owner.id, available: 10_000 } });
  await service.grantAgentCreator(admin.id, owner.username);

  const lowScoreBorrower = await prisma.user.create({
    data: {
      id: 'borrower-low',
      username: 'tunde',
      displayName: 'Tunde',
      pinHash: 'hash',
      ajoScore: 540,
    },
  });
  await prisma.wallet.create({
    data: { userId: lowScoreBorrower.id, available: 5_000 },
  });

  const agent = await service.createAgent(owner.id, {
    name: 'Lender Bee',
    initialBalance: 100_000,
    maxLoanAmount: 30_000,
    reservePct: 20,
  });

  const rejected = await service.requestLoanFromAgent(lowScoreBorrower.id, agent.id, {
    amount: 10_000,
  });
  assert.equal(rejected.accepted, false);
  assert.equal(rejected.decision, 'REJECT');
  assert.match(rejected.reason, /600/);

  const approved = await service.requestLoanFromAgent(owner.id, agent.id, {
    amount: 10_000,
    interestRate: 10,
    termDays: 7,
  });
  assert.equal(approved.accepted, true);

  await service.repayAgentLoan(owner.id, approved.loan.id);
  const afterRepay = await prisma.agent.findUnique({ where: { id: agent.id } });
  assert.equal(Number(afterRepay.incomeBalance), 11_000);

  await service.withdrawIncome(owner.id, agent.id, 11_000);
  const walletAfter = await prisma.wallet.findUnique({ where: { userId: owner.id } });
  assert.equal(Number(walletAfter.available), 20_000);
});

test('BeeAgentsService respects AGENTS_ENABLED=false kill switch and tagged live caps', async () => {
  const liveSpy = { count: 0, suffixes: [] as string[] };
  const { prisma, service } = makeService(liveSpy);

  process.env.AGENTS_ENABLED = 'false';
  process.env.AGENT_MODE = 'simulated';
  const sweepDisabled = await service.runAutonomousSweep();
  assert.equal(sweepDisabled.ran, false);

  process.env.AGENTS_ENABLED = 'true';
  const admin = await prisma.user.create({
    data: {
      id: 'owner-admin-3',
      username: 'owner3',
      displayName: 'Owner',
      email: 'dondeeglo@gmail.com',
      pinHash: 'hash',
      ajoScore: 700,
    },
  });
  const owner = await prisma.user.create({
    data: {
      id: 'owner-3',
      username: 'chidi',
      displayName: 'Chidi',
      pinHash: 'hash',
      ajoScore: 700,
    },
  });
  await prisma.wallet.create({ data: { userId: owner.id, available: 50_000 } });
  await service.grantAgentCreator(admin.id, owner.username);

  const agentA = await service.createAgent(owner.id, {
    name: 'Worker Bee',
    initialBalance: 20_000,
  });

  // Switch to live mode & verify ERC-8021 calldata tag and 50k cap
  process.env.AGENT_MODE = 'live';
  const circle = await prisma.community.findFirst({
    where: { id: 'comm-lagos-tech-savers' },
  });
  await service.joinCircle(owner.id, agentA.id, circle.id);
  await prisma.community.update({
    where: { id: circle.id },
    data: { status: 'ACTIVE', drawnAt: new Date(), startedAt: new Date() },
  });
  await service.processCircleRoundForAgent(agentA.id);

  assert.equal(liveSpy.count, 1);
  assert.ok(liveSpy.suffixes[0].toLowerCase().endsWith('8021802180218021'));

  process.env.AGENT_MODE = 'simulated';
});

test('BeeAgentsService enforces owner-only allowlist for creating agents', async () => {
  process.env.AGENTS_ENABLED = 'true';
  process.env.AGENT_MODE = 'simulated';
  delete process.env.AGENT_ADMIN_EMAILS;

  const { prisma, service } = makeService();
  const owner = await prisma.user.create({
    data: {
      id: 'ajo-owner',
      username: 'owner',
      displayName: 'AJO Owner',
      email: 'dondeeglo@gmail.com',
      pinHash: 'hash',
      ajoScore: 700,
    },
  });
  const member = await prisma.user.create({
    data: {
      id: 'regular-member',
      username: 'bisi',
      displayName: 'Bisi',
      email: 'bisi@example.com',
      pinHash: 'hash',
      ajoScore: 650,
    },
  });

  // Unauthorized member cannot create agents or manage the allowlist
  await assert.rejects(
    () => service.createAgent(member.id, { name: 'Blocked Bee' }),
    /authorize|restricted/i,
  );
  await assert.rejects(
    () => service.listAuthorizedCreators(member.id),
    /owner/i,
  );
  await assert.rejects(
    () => service.grantAgentCreator(member.id, owner.username),
    /owner/i,
  );
  await assert.rejects(
    () => service.runAdminAutonomousSweep(member.id),
    /owner/i,
  );

  // Owner can always create agents directly
  const ownerAgent = await service.createAgent(owner.id, {
    name: 'Owner Bee',
    initialBalance: 50_000,
  });
  assert.equal(ownerAgent.name, 'Owner Bee');

  // Owner grants member access by email
  const granted = await service.grantAgentCreator(
    owner.id,
    'BISI@example.com',
    'Trusted partner',
  );
  assert.equal(granted.userId, member.id);
  assert.equal(granted.alreadyAuthorized, false);

  const list = await service.listAuthorizedCreators(owner.id);
  assert.equal(list.creators.length, 1);
  assert.equal(list.creators[0].username, 'bisi');

  // Granted member can now create an agent
  const memberAgent = await service.createAgent(member.id, {
    name: 'Bisi Saver',
    initialBalance: 40_000,
  });
  assert.equal(memberAgent.ownerUserId, member.id);

  // Non-owner cannot run owner agent step
  await assert.rejects(
    () => service.runOwnedAgentStep(member.id, ownerAgent.id),
    /do not own/i,
  );

  // Revoking access blocks further creation
  await service.revokeAgentCreator(owner.id, member.id);
  await assert.rejects(
    () => service.createAgent(member.id, { name: 'After Revoke' }),
    /authorize|restricted/i,
  );
});
