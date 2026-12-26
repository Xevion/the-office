/** Serves the addresses made by `app/lib/imageProvider.ts`, by handing them to IPX. */
export default defineEventHandler((event) => {
  const [modifiers = '', ...source] = getRouterParam(event, 'path')!.split('/');
  return event.fetch(`/_ipx/${modifiers.replaceAll('~', '&')}/${source.join('/')}`);
});
