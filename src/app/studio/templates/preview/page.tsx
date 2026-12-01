import Link from "next/link";
import { notFound } from "next/navigation";
import { ProfileCard } from "@/components/profile-card";
import { CopyLink } from "@/components/copy-link";
import { defaultProfileWidgets } from "@/lib/profile-widgets";
import { defaultAppearance, profileAppearance, themes, textSections } from "@/lib/profile";
import { studioTemplates } from "@/lib/studio-templates";
import { readStudioDraft, requireAccount, type StudioProfileQuery } from "@/lib/profiles-server";
import { useStudioTemplate } from "@/app/studio/templates/actions";
import { z } from "zod";

export const metadata={title:"Template preview",robots:{index:false,follow:false}};
const idSchema=z.string().min(1).max(120);

export default async function TemplatePreview({searchParams}:{searchParams:Promise<StudioProfileQuery & {template?:string}>}){
 const params=await searchParams;
 const draft=await readStudioDraft(params.profile);
 const id=idSchema.safeParse(params.template);
 if(!id.success)notFound();
 const builtin=studioTemplates.find(item=>item.id===id.data);
 let preview:{id:string;name:string;description:string;theme:typeof themes[number];appearance:z.infer<typeof profileAppearance>;sections:z.infer<typeof textSections>}|null=null;
 if(builtin){
  preview={id:builtin.id,name:builtin.name,description:builtin.description,theme:builtin.theme,appearance:builtin.appearance,sections:builtin.sections};
 }else{
  const validId=z.uuid().safeParse(id.data);
  if(!validId.success)notFound();
  const {client}=await requireAccount();
  const {data,error}=await client.rpc("get_community_template",{p_id:validId.data});
  const parsed=z.object({id:z.uuid(),title:z.string(),description:z.string(),config:z.object({
    theme:z.enum(themes),appearance:z.record(z.string(),z.unknown()),sections:z.unknown()
  })}).safeParse(data);
  if(error||!parsed.success)notFound();
  const appearance=profileAppearance.safeParse({...defaultAppearance,...parsed.data.config.appearance});
  const sections=textSections.safeParse(parsed.data.config.sections??[]);
  if(!appearance.success||!sections.success)notFound();
  preview={id:parsed.data.id,name:parsed.data.title,description:parsed.data.description,
    theme:parsed.data.config.theme,appearance:appearance.data,sections:sections.data};
 }
 if(!preview)notFound();
 const profile={seo:{title:"",description:""},username:"template-preview",display_name:"Your name",
  bio:"A preview of this Snoozer profile design.",theme:preview.theme,indexable:false,avatar:null,
  appearance:preview.appearance,blocks:[],pageLayout:{version:1 as const,items:[]},gallery:[],badges:[],
  widgets:defaultProfileWidgets,links:[{label:"Your website",url:"https://example.com/"}],sections:preview.sections};
 const profileQuery=typeof params.profile==="string"?"&profile="+encodeURIComponent(params.profile):"";
 const sharePath="/studio/templates/preview?template="+encodeURIComponent(preview.id)+profileQuery;
 return <main className="shell studio-shell studio-template-preview-page stack">
  <header className="studio-page-heading"><div><p className="eyebrow">TEMPLATE LIBRARY / PREVIEW</p>
   <h1>{preview.name}</h1><p className="muted">{preview.description}</p></div>
   <div className="actions">
    {draft&&<form action={useStudioTemplate} className="studio-template-preview-apply">
     <input type="hidden" name="template" value={preview.id}/>
     <input type="hidden" name="profile" value={draft.profile_id}/>
     <button className="button primary" type="submit">Continue to customise</button>
    </form>}
    <CopyLink path={sharePath} label="Copy template link"/>
    <Link className="button small" href={"/studio/templates"+(profileQuery?"?profile="+encodeURIComponent(params.profile as string):"")}>Back to templates</Link>
   </div>
  </header>
  <div className="studio-template-preview-canvas"><ProfileCard profile={profile} preview previewLabel={preview.name+" preview"} avatarSrc="/icon.svg"/></div>
  {draft&&<p className="studio-template-preview-note">This opens the design in Studio with @{draft.username} selected. Review it in the editor, choose Apply template design, then publish when you are ready.</p>}
 </main>;
}
