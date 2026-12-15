// Set only after verifying the Farm deployment and server-side contract.
export const farmOrigin = '';
export function farmConnection(origin) {
  const enabled = Boolean(origin && origin.startsWith('https://') && new URL(origin).origin === origin);
  async function call(client, body) {
    if (!enabled) throw Error('Integration pending');
    const {data,error} = await client.functions.invoke('farm-bridge',{body,signal:AbortSignal.timeout(9000)});
    if (error || !data) throw Error('Farm unavailable');
    return data;
  }
  async function access(client, context) {
    if (!enabled || context.can_enter !== true || !context.user_id || context.module_eligibility?.farm === false) return null;
    const state = await call(client,{action:'access'});
    if (state.user_id !== context.user_id) throw Error('Account changed');
    const allowed = state.status === 'approved' && state.allowed === true;
    return {allowed,is_admin:allowed && state.is_admin === true,status:state.status};
  }
  function bind(button, client, context, active) {
    button.type='button';
    button.addEventListener('click', async () => {
      if (!active() || button.disabled) return;
      button.disabled=true;
      try {
        const data=await call(client,{action:'launch'});
        const session=await client.auth.getSession();
        if (!active() || !button.isConnected) return;
        if (session.error || session.data.session?.user.id!==context.user_id || data.user_id!==context.user_id ||
            data.origin!==origin || typeof data.ticket!=='string' || !/^[A-Za-z0-9_-]{43,128}$/.test(data.ticket)) throw Error();
        const form=document.createElement('form'), input=document.createElement('input');
        form.method='post';form.action=origin+'/api/tcms/consume';
        input.type='hidden';input.name='ticket';input.value=data.ticket;
        form.append(input);document.body.append(form);form.submit();form.remove();
      } catch {
        if (active()) button.textContent=globalThis.TCMSI18n?.t('Check access') || 'Check access';
      } finally { button.disabled=false; }
    });
  }
  return {enabled,access,bind,assign:(client,user_id)=>call(client,{action:'assign',user_id})};
}
export const farm = farmConnection(farmOrigin);
