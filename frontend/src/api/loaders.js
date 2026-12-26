import { projectApi, vacancyApi } from './endpoints';
import { asArray } from '../utils/data';
import { normalizePagination } from '../utils/pagination';

export async function loadProjectList(params = {}) {
  const { data } = await projectApi.list(params);

  return {
    items: asArray(data.projects),
    pagination: normalizePagination(data.pagination),
  };
}

export async function loadProjectWithVacancies(projectId, params = {}) {
  const [projectResponse, vacanciesResponse] = await Promise.all([
    projectApi.get(projectId),
    projectApi.vacancies(projectId, params),
  ]);

  return {
    project: projectResponse.data.project || null,
    vacancies: asArray(vacanciesResponse.data.vacancies),
    pagination: normalizePagination(vacanciesResponse.data.pagination),
  };
}

export async function loadVacancyDetails(vacancyId) {
  const { data } = await vacancyApi.get(vacancyId);

  return {
    vacancy: data.vacancy || null,
    project: data.vacancy?.project || null,
  };
}
