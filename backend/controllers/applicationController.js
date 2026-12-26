const applicationService = require('../services/applicationService');

async function applyToVacancy(req, res) {
  const application = await applicationService.applyToVacancy(
    req.params.vacancyId,
    req.user,
    req.body,
  );

  res.status(201).json({ application });
}

async function getMyApplications(req, res) {
  const result = await applicationService.getMyApplications(req.user.user_id, req.query);
  res.json({ applications: result.items, pagination: result.pagination });
}

async function makeDecision(req, res) {
  const application = await applicationService.makeDecision(
    req.params.applicationId,
    req.body,
    req.user,
  );

  res.json({ application });
}

async function withdrawApplication(req, res) {
  const application = await applicationService.withdrawApplication(
    Number(req.params.applicationId),
    req.user,
  );
  res.json({ application });
}

async function getVacancyApplications(req, res) {
  const result = await applicationService.getVacancyApplications(
    req.params.vacancyId,
    req.user,
    req.query,
  );

  res.json({ applications: result.items, pagination: result.pagination });
}

module.exports = {
  applyToVacancy,
  getMyApplications,
  getVacancyApplications,
  makeDecision,
  withdrawApplication,
};
