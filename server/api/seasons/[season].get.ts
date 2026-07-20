import { getSeason } from '~~/server/utils/data';

export default defineEventHandler((event) => {
  const season = getSeason(Number(getRouterParam(event, 'season')));
  if (!season) throw createError({ statusCode: 404, statusMessage: 'Season not found' });
  return season;
});
