import { projectApi, vacancyApi } from './endpoints';
import { asArray } from '../utils/data';

export async function loadProjectList(params = {}) {
  const { data } = await projectApi.list(params);
  return asArray(data.projects);
}

export async function loadProjectWithVacancies(projectId, params = {}) {
  const [projectResponse, vacanciesResponse] = await Promise.all([
    projectApi.get(projectId),
    projectApi.vacancies(projectId, params),
  ]);

  return {
    project: projectResponse.data.project || null,
    vacancies: asArray(vacanciesResponse.data.vacancies),
  };
}

export async function loadVacancyDetails(vacancyId) {
  const { data } = await vacancyApi.get(vacancyId);

  return {
    vacancy: data.vacancy || null,
    project: data.vacancy?.project || null,
  };
}
