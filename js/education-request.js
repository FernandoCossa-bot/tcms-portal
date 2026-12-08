const endpoint='https://stzxapveaocuzbidpfng.supabase.co/functions/v1/portal-bridge';
export async function educationRequest(client,rpc='education_get_access',args={}){
 const {data:{session},error}=await client.auth.getSession();
 if(error||!session)throw Error('Sign in to the Portal first.');
 const response=await fetch(endpoint,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({rpc,args}),signal:AbortSignal.timeout(20000)});
 const result=await response.json();
 if(!response.ok){const error=Error(result.error||'Education access unavailable.');error.status=response.status;throw error;}
 return result.data;
}
