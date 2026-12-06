const prisma = require('../db');
const {
  MEMBER_ROLE_PM,
  MEMBER_ROLE_INTERVIEWER,
  isGenericCandidateRole,
  isOwnerProjectManager,
  memberEntryKey,
  shouldPruneStaleMember,
} = require('../utils/projectMemberRoles');

async function loadDismissalKeys(projectId) {
  const dismissals = await prisma.projectMemberDismissal.findMany({
    where: { project_id: Number(projectId) },
    select: {
      user_id: true,
      role_in_project: true,
    },
  });

  return new Set(
    dismissals.map((entry) => memberEntryKey(entry.user_id, entry.role_in_project)),
  );
}

async function pruneGenericCandidateDuplicates(projectId) {
  const members = await prisma.projectMember.findMany({
    where: { project_id: Number(projectId) },
  });

  const byUser = new Map();

  for (const member of members) {
    if (!byUser.has(member.user_id)) {
      byUser.set(member.user_id, []);
    }

    byUser.get(member.user_id).push(member);
  }

  const idsToDelete = [];

  for (const userMembers of byUser.values()) {
    const genericMembers = userMembers.filter((member) => isGenericCandidateRole(member.role_in_project));
    const specificMembers = userMembers.filter((member) => !isGenericCandidateRole(member.role_in_project));

    if (genericMembers.length && specificMembers.length) {
      idsToDelete.push(...genericMembers.map((member) => member.id));
    }
  }

  if (idsToDelete.length) {
    await prisma.projectMember.deleteMany({
      where: { id: { in: idsToDelete } },
    });
  }
}

async function pruneStaleMembers(project, entryKeys) {
  const members = await prisma.projectMember.findMany({
    where: { project_id: project.project_id },
  });

  const idsToDelete = members
    .filter((member) => shouldPruneStaleMember(member, project, entryKeys))
    .map((member) => member.id);

  if (idsToDelete.length) {
    await prisma.projectMember.deleteMany({
      where: { id: { in: idsToDelete } },
    });
  }
}

async function syncProjectMembers(projectId) {
  const project = await prisma.project.findUnique({
    where: { project_id: Number(projectId) },
    include: {
      vacancies: {
        include: {
          applications: {
            include: {
              interviews: true,
            },
          },
        },
      },
    },
  });

  if (!project) {
    return;
  }

  const dismissalKeys = await loadDismissalKeys(projectId);
  const entries = new Map();

  function addEntry(userId, roleInProject) {
    const key = memberEntryKey(userId, roleInProject);

    if (dismissalKeys.has(key)) {
      return;
    }

    if (isGenericCandidateRole(roleInProject)) {
      const hasSpecificRole = [...entries.values()].some(
        (entry) => entry.user_id === userId && !isGenericCandidateRole(entry.role_in_project),
      );

      if (hasSpecificRole) {
        return;
      }
    }

    entries.set(key, {
      project_id: project.project_id,
      user_id: userId,
      role_in_project: roleInProject,
    });
  }

  addEntry(project.owner_id, MEMBER_ROLE_PM);

  for (const vacancy of project.vacancies) {
    for (const application of vacancy.applications) {
      if (application.status === 'ACCEPTED') {
        addEntry(application.user_id, vacancy.title);
      }

      for (const interview of application.interviews) {
        if (interview.status !== 'CANCELED') {
          addEntry(interview.interviewer_id, MEMBER_ROLE_INTERVIEWER);
        }
      }
    }
  }

  await Promise.all(
    [...entries.values()].map((entry) => prisma.projectMember.upsert({
      where: {
        project_id_user_id_role_in_project: {
          project_id: entry.project_id,
          user_id: entry.user_id,
          role_in_project: entry.role_in_project,
        },
      },
      create: entry,
      update: {},
    })),
  );

  await pruneStaleMembers(project, new Set(entries.keys()));
  await pruneGenericCandidateDuplicates(project.project_id);
}

module.exports = {
  MEMBER_ROLE_PM,
  MEMBER_ROLE_INTERVIEWER,
  syncProjectMembers,
};
