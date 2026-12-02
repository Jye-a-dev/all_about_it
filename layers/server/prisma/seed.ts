import { PrismaClient, Role, TemplateStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const adminUser = await prisma.user.upsert({
    where: { githubId: 'seed-admin-001' },
    update: {
      username: 'allaboutit-admin',
      role: Role.ADMIN,
    },
    create: {
      githubId: 'seed-admin-001',
      username: 'allaboutit-admin',
      email: 'admin@allaboutit.local',
      role: Role.ADMIN,
    },
  });

  const defaultTechStacks = [
    {
      slug: 'client-nextjs',
      layer: 'client',
      name: 'Next.js Client Portal',
      language: 'TypeScript',
      repoUrl: 'https://github.com/allaboutit-org/NextJS_Template',
      defaultPort: 5000,
      byColor: '#3B82F6',
      archType: 'Modular Monolith',
      scaleTags: ['Solo', 'ĐAMH', 'ĐATN', 'Start Up'],
      ratingScore: 5.0,
      status: TemplateStatus.APPROVED,
      isActive: true,
    },
    {
      slug: 'server-nestjs',
      layer: 'server',
      name: 'NestJS Core API',
      language: 'TypeScript',
      repoUrl: 'https://github.com/allaboutit-org/NestJS_Template',
      defaultPort: 3000,
      byColor: '#EF4444',
      archType: 'Modular Monolith',
      scaleTags: ['Solo', 'ĐAMH', 'ĐATN', 'Start Up'],
      ratingScore: 5.0,
      status: TemplateStatus.APPROVED,
      isActive: true,
    },
    {
      slug: 'ai-fastapi',
      layer: 'ai',
      name: 'FastAPI RAG Copilot',
      language: 'Python',
      repoUrl: 'https://github.com/allaboutit-org/FastAPI_Template',
      defaultPort: 3100,
      byColor: '#10B981',
      archType: 'Lean RAG Service',
      scaleTags: ['ĐATN', 'Start Up'],
      ratingScore: 5.0,
      status: TemplateStatus.APPROVED,
      isActive: true,
    },
  ];

  for (const stack of defaultTechStacks) {
    await prisma.techStack.upsert({
      where: { slug: stack.slug },
      update: {
        layer: stack.layer,
        name: stack.name,
        language: stack.language,
        repoUrl: stack.repoUrl,
        defaultPort: stack.defaultPort,
        byColor: stack.byColor,
        archType: stack.archType,
        scaleTags: stack.scaleTags,
        ratingScore: stack.ratingScore,
        status: stack.status,
        isActive: stack.isActive,
      },
      create: stack,
    });
  }

  console.log(
    `Seeded admin (${adminUser.username}) and ${defaultTechStacks.length} core TechStack records.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error('Database seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
