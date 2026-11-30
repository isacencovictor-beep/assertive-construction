import { createClient } from "npm:@supabase/supabase-js@2.49.4";
const site="https://isacencovictor-beep.github.io/assertive-construction/marketplace/";
const headers={"Access-Control-Allow-Origin":new URL(site).origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS"};
const reply=(data:object,status=200)=>Response.json(data,{status,headers});
Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response(null,{headers});
  if(req.method!=="POST")return reply({error:"POST required"},405);
  try {
    const token=req.headers.get("Authorization")||"";
    const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:token}}});
    const {data:{user}}=await db.auth.getUser(token.replace(/^Bearer /i,""));
    if(!user)return reply({error:"Sign in again."},401);
    const {quotation_id}=await req.json();
    const {data:q}=await db.from("quotations").select("id,amount,status,pricing_mode,jobs!inner(owner_id,title)").eq("id",quotation_id).eq("jobs.owner_id",user.id).maybeSingle();
    if(!q||q.status!=="accepted"||q.pricing_mode!=="fixed")return reply({error:"An accepted fixed-price quotation is required."},403);
    const {data:payment,error}=await db.from("job_payments").select("state").eq("quotation_id",q.id).maybeSingle();
    if(error||(payment&&payment.state!=="awaiting_payment"))return reply({error:"Payment is unavailable for this quotation."},409);
    const key=Deno.env.get("STRIPE_TEST_SECRET_KEY");
    if(!key?.startsWith("sk_test_"))return reply({message:"Test checkout is awaiting Stripe configuration."});
    const base="https://api.stripe.com/v1/checkout/sessions";
    const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const amount=Math.round(Number(q.amount)*100);
    const {error:insertError}=await admin.from("job_payments").upsert({quotation_id:q.id,amount_pence:amount},{onConflict:"quotation_id",ignoreDuplicates:true});
    if(insertError)throw Error();
    const {data:record,error:readError}=await admin.from("job_payments").select("stripe_session_id,state,amount_pence").eq("quotation_id",q.id).single();
    if(readError||record.state!=="awaiting_payment"||record.amount_pence!==amount)throw Error();
    if(record.stripe_session_id){
      const previous=await fetch(base+"/"+encodeURIComponent(record.stripe_session_id),{headers:{Authorization:"Bearer "+key}});
      if(!previous.ok)throw Error();
      const session=await previous.json();
      if(session.status==="open")return reply({url:session.url});
      if(session.status!=="expired")return reply({message:"This checkout has already been completed."});
    }
    const body=new URLSearchParams({mode:"payment","payment_method_types[0]":"card","line_items[0][quantity]":"1","line_items[0][price_data][currency]":"gbp","line_items[0][price_data][unit_amount]":String(amount),"line_items[0][price_data][product_data][name]":"Accepted construction quotation","client_reference_id":q.id,"payment_intent_data[metadata][quotation_id]":q.id,"metadata[quotation_id]":q.id,success_url:site,cancel_url:site});
    const response=await fetch(base,{method:"POST",headers:{Authorization:"Bearer "+key,"Idempotency-Key":"quote-"+q.id+"-"+(record.stripe_session_id||"initial")},body});
    if(!response.ok)throw Error();
    const session=await response.json();
    const {error:saveError}=await admin.from("job_payments").update({stripe_session_id:session.id}).eq("quotation_id",q.id);
    if(saveError)throw Error();
    return reply({url:session.url});
  }catch{return reply({error:"Checkout unavailable. Please try again later."},503)}
});