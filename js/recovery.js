const redirectTo = 'https://fernandocossa-bot.github.io/tcms-portal/index.html';

export function resetFailure(error) {
  if(error?.code==='over_email_send_rate_limit')
    return 'The Portal has reached its hourly email limit. Wait one hour before trying again.';
  if(error?.code==='email_address_not_authorized')
    return 'The current email service cannot deliver this reset. Contact the Portal administrator.';
  if(error?.status===429)
    return 'Too many requests. Wait a few minutes before trying again.';
  return 'Could not request a reset. Try again later.';
}

export async function sendReset(client,email) {
  const {error} = await client.auth.resetPasswordForEmail(email.trim(), {redirectTo});
  if (error && !['user_not_found','email_not_confirmed'].includes(error.code)) throw error;
}

export async function startRecovery(library,config) {
  const find = selector => document.querySelector(selector);
  const params = new URLSearchParams(location.hash.slice(1));
  const callback = Boolean(location.hash && (params.has('error') || params.get('type')==='recovery'));
  history.replaceState(null,'','./index.html?recover');
  // Keep recovery credentials out of the normal Portal session and other tabs.
  const client = library.createClient(config.SUPABASE_URL,config.SUPABASE_PUBLISHABLE_KEY,{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'tcms-recovery'}
  });
  const status=find('#auth-status'), request=find('#request-reset'), finish=find('#finish-reset');
  find('#sign-in-form').hidden=true;
  find('a[href="./index.html?recover"]').hidden=true;
  find('.page-intro').hidden=true;
  find('h1').textContent='Reset password';
  find('#recovery').hidden=false;
  request.onsubmit=async event=>{
    event.preventDefault();
    const button=request.querySelector('button');
    if(button.disabled)return;
    button.disabled=true;
    try{
      await sendReset(client,find('#reset-email').value);
      request.hidden=true;
      status.textContent='If eligible, check your inbox and spam. Use only the newest email. In Gmail, expand the last message and click the three dots to see hidden text.';
    }catch(error){
      status.textContent=resetFailure(error);
      button.disabled=error?.code==='over_email_send_rate_limit';
      if(button.disabled)setTimeout(()=>{button.disabled=false;},3600000);
    }
  };
  if(!callback){
    status.textContent='Enter your registered email address.';
    request.hidden=false;
    return;
  }
  try{
    const access_token=params.get('access_token'),refresh_token=params.get('refresh_token');
    if(params.has('error')||!access_token||!refresh_token)throw Error();
    const {error}=await client.auth.setSession({access_token,refresh_token});
    if(error)throw error;
    const result=await client.auth.getUser();
    if(result.error||!result.data.user?.email)throw Error();
    find('#reset-account').textContent=result.data.user.email;
  }catch(error){
    status.textContent=error?.status===0 || error?.status>=500 || error?.name==='AuthRetryableFetchError'
      ? 'We could not verify the link. Check your connection and try opening the newest email again.'
      : 'This link is invalid or expired. Open the newest reset email. Each new request replaces the previous link.';
    request.hidden=false;
    return;
  }
  status.textContent='Resetting your password signs you out on all devices.';
  finish.onsubmit=async event=>{
    event.preventDefault();
    const button=finish.querySelector('button[type="submit"]'),password=find('#new-pass').value;
    if(button.disabled)return;
    if(password.length<12||password!==find('#repeat-pass').value){
      status.textContent='Use at least 12 characters and enter the same password in both fields.';
      return;
    }
    button.disabled=true;
    try{
      const {error}=await client.auth.updateUser({password});
      if(error)throw error;
    }catch{
      status.textContent='Use a different password or request a new link.';
      button.disabled=false;
      return;
    }
    finish.reset();
    finish.hidden=true;
    try{
      const {error}=await client.auth.signOut({scope:'global'});
      if(error)throw error;
      status.textContent='Password reset. Sign in again.';
    }catch{
      status.textContent='Password changed. Session sign-out could not be confirmed.';
    }
  };
  finish.hidden=false;
}
