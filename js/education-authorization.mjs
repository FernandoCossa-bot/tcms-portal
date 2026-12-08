// Consent controller for the Portal OAuth authorization page, prepared but not routed yet.
// The registered client and exact callback come from reviewed deployment configuration.
export function createEducationAuthorization({auth, getContext, clientId, callback}) {
  let pending = null, busy = false;
  function checkConfiguration() {
    if (!clientId || !callback || new URL(callback).protocol !== 'https:') throw Error('Education authorization is not configured.');
  }
  async function eligible() {
    const {data,error} = await auth.getUser();
    if (error || !data?.user) throw Error('Sign in through the Portal.');
    const context = await getContext();
    if (context?.user_id !== data.user.id || context.can_enter !== true) throw Error('Complete the Portal account requirements first.');
    return data.user.id;
  }
  function verifiedRedirect(value) {
    const url = new URL(value), approved = new URL(callback);
    if (url.origin !== approved.origin || url.pathname !== approved.pathname || url.hash ||
        [...url.searchParams.keys()].some(key => !['code','state','error','error_description','iss'].includes(key))) throw Error('Unexpected authorization redirect.');
    return url.href;
  }
  async function inspect(authorizationId) {
    checkConfiguration();
    pending = null;
    if (typeof authorizationId !== 'string' || !authorizationId || authorizationId.length > 200) throw Error('Invalid authorization request.');
    const userId = await eligible();
    const {data,error} = await auth.oauth.getAuthorizationDetails(authorizationId);
    if (error || !data) throw Error('Authorization request is unavailable.');
    // Even an already-consented request must match the registered destination.
    if (!data.authorization_id && data.redirect_url) return {redirect:verifiedRedirect(data.redirect_url)};
    if (data.client?.id !== clientId || data.redirect_uri !== callback || data.authorization_id !== authorizationId || data.user?.id !== userId) throw Error('This client or account is not the approved Education authorization.');
    const scopes = String(data.scope || '').split(' ').filter(Boolean);
    if (scopes.some(scope => !['openid','profile','email'].includes(scope))) throw Error('Unexpected requested permissions.');
    pending = {authorizationId, userId};
    return {clientName:data.client.name, callback, scopes};
  }
  async function decide(approve) {
    if (!pending || busy || typeof approve !== 'boolean') throw Error('No pending authorization.');
    busy = true;
    const request = pending;
    pending = null;
    try {
      if (await eligible() !== request.userId) throw Error('The Portal account changed. Restart authorization.');
      const operation = approve ? 'approveAuthorization' : 'denyAuthorization';
      const {data,error} = await auth.oauth[operation](request.authorizationId, {skipBrowserRedirect:true});
      if (error || !data?.redirect_url) throw Error('Authorization could not be completed.');
      return verifiedRedirect(data.redirect_url);
    } finally { busy = false; }
  }
  return Object.freeze({inspect, decide});
}
