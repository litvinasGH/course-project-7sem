const vacancyService = require('../services/vacancyService');

async function searchVacancies(req, res) {
  const result = await vacancyService.searchVacancies(req.query, req.user);
  res.json({ vacancies: result.items, pagination: result.pagination });
}

async function getProjectVacancies(req, res) {
  const result = await vacancyService.getProjectVacancies(
    req.params.projectId,
    req.user,
    req.query,
  );
  res.json({ vacancies: result.items, pagination: result.pagination });
}

async function getVacancy(req, res) {
  const vacancy = await vacancyService.getVacancy(req.params.vacancyId, req.user);
  res.json({ vacancy });
}

async function createVacancy(req, res) {
  const vacancy = await vacancyService.createVacancy(req.params.projectId, req.body, req.user);
  res.status(201).json({ vacancy });
}

async function updateVacancy(req, res) {
  const vacancy = await vacancyService.updateVacancy(req.params.vacancyId, req.body, req.user);
  res.json({ vacancy });
}

async function deleteVacancy(req, res) {
  await vacancyService.deleteVacancy(req.params.vacancyId, req.user);
  res.status(204).send();
}

module.exports = {
  searchVacancies,
  getProjectVacancies,
  getVacancy,
  createVacancy,
  updateVacancy,
  deleteVacancy,
};
