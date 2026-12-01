const DETAIL_PATH = /^\/(movie|show)\//;

export default defineNuxtRouteMiddleware(async (to) => {
  const user = await getCurrentUser()

  if (!user) {
    if (DETAIL_PATH.test(to.path)) {
      rememberReturnPath(to.fullPath);
      return await navigateTo("/login");
    }
    return await navigateTo({
      path: '/login',
      query: {
        redirect: to.fullPath,
      },
    })
  }
})
