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
  const applications = await applicationService.getMyApplications(req.user.user_id);
  res.json({ applications });
}

async function makeDecision(req, res) {
  const application = await applicationService.makeDecision(
    req.params.applicationId,
    req.body,
    req.user,
  );

  res.json({ application });
}

async function getVacancyApplications(req, res) {
  const applications = await applicationService.getVacancyApplications(
    req.params.vacancyId,
    req.user,
  );

  res.json({ applications });
}

module.exports = {
  applyToVacancy,
  getMyApplications,
  getVacancyApplications,
  makeDecision,
};
