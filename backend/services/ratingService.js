const prisma = require('../db');
const {
  getLatestCompletedInterview,
  hasInterviewBeenConducted,
  isInterviewFinalized,
} = require('../utils/interviewHelpers');

const RECOMMENDATION_WEIGHTS = {
  RECOMMENDED: 1,
  RESERVE: 0.75,
  ADDITIONAL_INTERVIEW: 0.5,
  NOT_RECOMMENDED: 0.25,
};

function round(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return null;
  }

  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function average(values) {
  if (!values.length) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function buildBadges(userRole, stats, rating) {
  const badges = [];

  if (userRole === 'CANDIDATE') {
    if (rating.sample_size >= 3 && rating.average_score >= 8) {
      badges.push('top_rated');
    }

    if (stats.accepted_applications >= 1) {
      badges.push('hired');
    }

    if (stats.total_applications >= 5) {
      badges.push('active_candidate');
    }
  }

  if (userRole === 'INTERVIEWER') {
    if (stats.interviews_completed >= 10) {
      badges.push('experienced_interviewer');
    }

    if (rating.sample_size >= 5 && rating.average_score >= 7) {
      badges.push('fair_evaluator');
    }
  }

  if (userRole === 'PROJECT_MANAGER') {
    if (stats.projects_owned >= 3) {
      badges.push('portfolio_builder');
    }

    if (stats.accepted_hires >= 3) {
      badges.push('trusted_pm');
    }
  }

  return badges;
}

function buildCandidateRatingData(applications, projectMembers) {
  const memberRoleByProject = new Map(
    (projectMembers || []).map((member) => [member.project_id, member.role_in_project]),
  );

  const scoredInterviews = applications
    .map((application) => {
      const interview = getLatestCompletedInterview(application.interviews);
      return interview?.result
        ? {
            score: interview.result.score,
            recommendation: interview.result.recommendation,
            project_name: application.vacancy.project.name,
            vacancy_title: application.vacancy.title,
            completed_at: interview.updated_at,
          }
        : null;
    })
    .filter(Boolean);

  const scores = scoredInterviews.map((entry) => entry.score);
  const averageScore = average(scores);
  const recommendationAverage = average(
    scoredInterviews.map((entry) => RECOMMENDATION_WEIGHTS[entry.recommendation] * 10),
  );

  const stats = {
    total_applications: applications.length,
    interviews_completed: applications.filter(
      (application) => application.interviews?.some((interview) => hasInterviewBeenConducted(interview.status)),
    ).length,
    accepted_applications: applications.filter(
      (application) => application.status === 'ACCEPTED',
    ).length,
    rejected_applications: applications.filter(
      (application) => application.status === 'REJECTED',
    ).length,
    active_applications: applications.filter(
      (application) => !['ACCEPTED', 'REJECTED', 'WITHDRAWN'].includes(application.status),
    ).length,
  };

  const numericRating = averageScore !== null
    ? round((averageScore * 0.7) + ((recommendationAverage ?? averageScore) * 0.3))
    : null;

  const projectEntries = new Map();

  for (const application of applications) {
    const project = application.vacancy.project;
    const existing = projectEntries.get(project.project_id);
    const isAccepted = application.status === 'ACCEPTED';

    if (!existing) {
      projectEntries.set(project.project_id, {
        project_id: project.project_id,
        name: project.name,
        relationship: isAccepted ? 'member' : 'application',
        role_in_project: memberRoleByProject.get(project.project_id)
          || (isAccepted ? application.vacancy.title : null),
      });
    } else if (isAccepted) {
      existing.relationship = 'member';
      existing.role_in_project = existing.role_in_project
        || memberRoleByProject.get(project.project_id)
        || application.vacancy.title;
    }
  }

  return {
    stats,
    rating: {
      value: numericRating,
      average_score: round(averageScore),
      scale_max: 10,
      sample_size: scores.length,
    },
    history: scoredInterviews
      .sort((left, right) => new Date(right.completed_at) - new Date(left.completed_at))
      .slice(0, 8)
      .map((entry) => ({
        score: entry.score,
        project_name: entry.project_name,
        vacancy_title: entry.vacancy_title,
        completed_at: entry.completed_at,
      })),
    projects: [...projectEntries.values()],
  };
}

function buildInterviewerRatingData(interviews) {
  const completedWithResults = interviews.filter(
    (interview) => isInterviewFinalized(interview.status) && interview.result,
  );

  const scores = completedWithResults.map((interview) => interview.result.score);
  const averageScore = average(scores);

  const stats = {
    interviews_assigned: interviews.length,
    interviews_completed: interviews.filter((interview) => hasInterviewBeenConducted(interview.status)).length,
    interviews_scheduled: interviews.filter((interview) => interview.status === 'SCHEDULED').length,
    results_submitted: completedWithResults.length,
    recommended_count: completedWithResults.filter(
      (interview) => interview.result.recommendation === 'RECOMMENDED',
    ).length,
  };

  return {
    stats,
    rating: {
      value: round(averageScore),
      average_score: round(averageScore),
      scale_max: 10,
      sample_size: scores.length,
    },
    history: completedWithResults
      .sort((left, right) => new Date(right.updated_at) - new Date(left.updated_at))
      .slice(0, 8)
      .map((interview) => ({
        score: interview.result.score,
        project_name: interview.application.vacancy.project.name,
        vacancy_title: interview.application.vacancy.title,
        completed_at: interview.updated_at,
      })),
    projects: [...new Map(
      interviews.map((interview) => [
        interview.application.vacancy.project.project_id,
        {
          project_id: interview.application.vacancy.project.project_id,
          name: interview.application.vacancy.project.name,
          relationship: 'interview',
        },
      ]),
    ).values()],
  };
}

function buildProjectManagerRatingData(projects) {
  const allApplications = projects.flatMap(
    (project) => project.vacancies.flatMap((vacancy) => vacancy.applications),
  );

  const acceptedHires = allApplications.filter(
    (application) => application.status === 'ACCEPTED',
  ).length;
  const openVacancies = projects.reduce(
    (count, project) => count + project.vacancies.filter((vacancy) => vacancy.status === 'OPEN').length,
    0,
  );

  const stats = {
    projects_owned: projects.length,
    open_vacancies: openVacancies,
    total_applications_received: allApplications.length,
    accepted_hires: acceptedHires,
    team_members: projects.reduce((count, project) => count + project.projectMembers.length, 0),
  };

  const hireRate = allApplications.length
    ? acceptedHires / allApplications.length
    : null;

  const numericRating = hireRate !== null && allApplications.length >= 3
    ? round(4 + (hireRate * 6))
    : null;

  return {
    stats,
    rating: {
      value: numericRating,
      average_score: numericRating,
      scale_max: 10,
      sample_size: allApplications.length,
    },
    history: [],
    projects: projects.map((project) => ({
      project_id: project.project_id,
      name: project.name,
      cover_image_url: project.cover_image_url || null,
      open_vacancy_count: project.vacancies.filter((vacancy) => vacancy.status === 'OPEN').length,
      relationship: 'owner',
    })),
  };
}

function groupBy(items, key) {
  const groups = new Map();

  for (const item of items) {
    const value = item[key];

    if (!groups.has(value)) {
      groups.set(value, []);
    }

    groups.get(value).push(item);
  }

  return groups;
}

async function calculateUserRatings(users) {
  const uniqueUsers = new Map();

  for (const user of users || []) {
    if (user?.user_id && !uniqueUsers.has(user.user_id)) {
      uniqueUsers.set(user.user_id, user);
    }
  }

  const result = new Map();

  if (!uniqueUsers.size) {
    return result;
  }

  const allUsers = [...uniqueUsers.values()];
  const candidateIds = allUsers.filter((user) => user.role === 'CANDIDATE').map((user) => user.user_id);
  const interviewerIds = allUsers.filter((user) => user.role === 'INTERVIEWER').map((user) => user.user_id);
  const managerIds = allUsers.filter((user) => user.role === 'PROJECT_MANAGER').map((user) => user.user_id);

  const [
    candidateApplications,
    candidateMemberships,
    interviewerInterviews,
    managerProjects,
  ] = await Promise.all([
    candidateIds.length
      ? prisma.application.findMany({
          where: { user_id: { in: candidateIds } },
          include: {
            vacancy: { include: { project: true } },
            interviews: {
              include: { result: true },
              orderBy: { round_number: 'asc' },
            },
          },
          orderBy: { created_at: 'desc' },
        })
      : [],
    candidateIds.length
      ? prisma.projectMember.findMany({
          where: { user_id: { in: candidateIds } },
        })
      : [],
    interviewerIds.length
      ? prisma.interview.findMany({
          where: { interviewer_id: { in: interviewerIds } },
          include: {
            result: true,
            application: {
              include: {
                vacancy: { include: { project: true } },
              },
            },
          },
          orderBy: { updated_at: 'desc' },
        })
      : [],
    managerIds.length
      ? prisma.project.findMany({
          where: { owner_id: { in: managerIds } },
          include: {
            vacancies: {
              include: {
                applications: true,
              },
            },
            projectMembers: true,
          },
          orderBy: { project_id: 'asc' },
        })
      : [],
  ]);

  const applicationsByUser = groupBy(candidateApplications, 'user_id');
  const membershipsByUser = groupBy(candidateMemberships, 'user_id');
  const interviewsByUser = groupBy(interviewerInterviews, 'interviewer_id');
  const projectsByOwner = groupBy(managerProjects, 'owner_id');

  for (const user of allUsers) {
    let data;

    if (user.role === 'INTERVIEWER') {
      data = buildInterviewerRatingData(interviewsByUser.get(user.user_id) || []);
    } else if (user.role === 'PROJECT_MANAGER') {
      data = buildProjectManagerRatingData(projectsByOwner.get(user.user_id) || []);
    } else {
      data = buildCandidateRatingData(
        applicationsByUser.get(user.user_id) || [],
        membershipsByUser.get(user.user_id) || [],
      );
    }

    result.set(user.user_id, {
      ...data.rating,
      badges: buildBadges(user.role, data.stats, data.rating),
      statistics: data.stats,
      history: data.history,
      projects: data.projects,
    });
  }

  return result;
}

async function calculateUserRating(user) {
  const ratings = await calculateUserRatings([user]);
  return ratings.get(user.user_id);
}

module.exports = {
  calculateUserRating,
  calculateUserRatings,
};
