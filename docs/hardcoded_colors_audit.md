# Hardcoded Tailwind Colors Audit

This file contains the remaining ~1,300 matches across 185 files needing semantic color refactoring.


`	ext

apps\admin\app\(admin)\analytics\agents\page.tsx:156:        
if (index === 0) return <Badge className="bg-yellow-500 
text-black"><Trophy className="h-3 w-3 mr-1" />Top 
Performer</Badge>
apps\admin\app\(admin)\analytics\agents\page.tsx:206:        
                <CardTitle className="text-3xl 
text-green-600">{teamAvg.tickets_resolved}</CardTitle>
apps\admin\app\(admin)\analytics\agents\page.tsx:212:        
                <CardTitle className="text-3xl 
text-blue-600">{teamAvg.avg_response_minutes}m</CardTitle>
apps\admin\app\(admin)\analytics\agents\page.tsx:218:        
                <CardTitle className="text-3xl 
text-purple-600">{teamAvg.sla_compliance}%</CardTitle>
apps\admin\app\(admin)\analytics\agents\page.tsx:305:        
                                    <div className="flex 
items-center gap-1 text-green-600">
apps\admin\app\(admin)\analytics\agents\page.tsx:313:        
                                    <div className="flex 
items-center gap-1 text-blue-600">
apps\admin\app\(admin)\analytics\agents\page.tsx:321:        
                                    <div className={`flex 
items-center gap-1 ${agent.sla_compliance_percentage >= 95 ? 
'text-green-600' : agent.sla_compliance_percentage >= 90 ? 
'text-yellow-600' : 'text-red-600'}`}>
apps\admin\app\(admin)\analytics\tickets\page.tsx:218:       
                 <CardTitle className="text-3xl 
text-blue-600">
apps\admin\app\(admin)\analytics\tickets\page.tsx:226:       
                 <CardTitle className="text-3xl 
text-green-600">
apps\admin\app\(admin)\analytics\tickets\page.tsx:234:       
                 <CardTitle className="text-3xl 
text-purple-600">
apps\admin\app\(admin)\analytics\page.tsx:204:              
<div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-950">
apps\admin\app\(admin)\analytics\page.tsx:205:               
 <Ticket className="h-6 w-6 text-blue-600" />
apps\admin\app\(admin)\analytics\page.tsx:218:              
<div className="p-2 rounded-lg bg-green-100 
dark:bg-green-950">
apps\admin\app\(admin)\analytics\page.tsx:219:               
 <Users className="h-6 w-6 text-green-600" />
apps\admin\app\(admin)\analytics\page.tsx:231:            
<div className="p-2 rounded-lg bg-purple-100 
dark:bg-purple-950">
apps\admin\app\(admin)\analytics\page.tsx:232:              
<Download className="h-6 w-6 text-purple-600" />
apps\admin\app\(admin)\analytics\page.tsx:330:              
<div className="text-center p-4 bg-blue-50 
dark:bg-blue-950/30 rounded-lg">
apps\admin\app\(admin)\analytics\page.tsx:331:               
 <p className="text-2xl font-bold 
text-blue-600">{data?.tickets.open || 0}</p>
apps\admin\app\(admin)\analytics\page.tsx:334:              
<div className="text-center p-4 bg-yellow-50 
dark:bg-yellow-950/30 rounded-lg">
apps\admin\app\(admin)\analytics\page.tsx:335:               
 <p className="text-2xl font-bold 
text-yellow-600">{data?.tickets.in_progress || 0}</p>
apps\admin\app\(admin)\analytics\page.tsx:338:              
<div className="text-center p-4 bg-green-50 
dark:bg-green-950/30 rounded-lg">
apps\admin\app\(admin)\analytics\page.tsx:339:               
 <p className="text-2xl font-bold 
text-green-600">{data?.tickets.resolved || 0}</p>
apps\admin\app\(admin)\analytics\page.tsx:342:              
<div className="text-center p-4 bg-purple-50 
dark:bg-purple-950/30 rounded-lg">
apps\admin\app\(admin)\analytics\page.tsx:343:               
 <p className="text-2xl font-bold text-purple-600">{data?.per
formance.avg_resolution_time.toFixed(1)}h</p>
apps\admin\app\(admin)\teams\page.tsx:647:                   
   <Calendar className="h-4 w-4 text-orange-500" />
apps\admin\app\(admin)\templates\page.tsx:65:  healthcare: 
'bg-red-50 text-red-700',
apps\admin\app\(admin)\templates\page.tsx:66:  hospitality: 
'bg-amber-50 text-amber-700',
apps\admin\app\(admin)\templates\page.tsx:67:  technology: 
'bg-blue-50 text-blue-700',
apps\admin\app\(admin)\templates\page.tsx:68:  education: 
'bg-indigo-50 text-indigo-700',
apps\admin\app\(admin)\templates\page.tsx:69:  retail: 
'bg-pink-50 text-pink-700',
apps\admin\app\(admin)\templates\page.tsx:70:  finance: 
'bg-emerald-50 text-emerald-700',
apps\admin\app\(admin)\templates\page.tsx:71:  
manufacturing: 'bg-orange-50 text-orange-700',
apps\admin\app\(admin)\templates\page.tsx:72:  realestate: 
'bg-cyan-50 text-cyan-700',
apps\admin\app\(admin)\tenants\[id]\page.tsx:491:            
    <div className="mb-4 p-4 bg-amber-50 
dark:bg-amber-900/20 border border-amber-200 
dark:border-amber-800 rounded-lg">
apps\admin\app\(admin)\tenants\[id]\page.tsx:493:            
            <Shield className="h-5 w-5 text-amber-600 
dark:text-amber-400 flex-shrink-0 mt-0.5" />
apps\admin\app\(admin)\tenants\[id]\page.tsx:495:            
                <p className="text-sm font-medium 
text-amber-900 dark:text-amber-100">
apps\admin\app\(admin)\tenants\[id]\page.tsx:498:            
                <p className="text-sm text-amber-700 
dark:text-amber-300 mt-1">
apps\admin\app\(admin)\tickets\page.tsx:296:                 
   <div className="p-4 bg-red-50 border-l-4 border-red-500 
text-red-700">
apps\admin\app\(admin)\tickets\page.tsx:314:                 
         className={`p-4 hover:bg-gray-50 
dark:hover:bg-gray-800 transition-colors 
${selectedTickets.has(ticket.id) ? 'bg-blue-50 
dark:bg-blue-950' : ''
apps\admin\app\(admin)\users\page.tsx:394:                  
<div className="p-4 bg-red-50 border-l-4 border-red-500 
text-red-700">
apps\admin\app\(admin)\users\page.tsx:407:                   
     className={`p-4 hover:bg-gray-50 dark:hover:bg-gray-800 
transition-colors ${selectedUsers.has(u.id) ? 'bg-blue-50 
dark:bg-blue-950' : ''}`}
apps\admin\app\(agent)\agent-ai-conversations\page.tsx:89:  
whatsapp: { icon: Phone, color: 'text-green-600', bgColor: 
'bg-green-50 dark:bg-green-950/30', borderColor: 
'border-green-200 dark:border-green-800', label: 'واتساب' },
apps\admin\app\(agent)\agent-ai-conversations\page.tsx:90:  
messenger: { icon: MessageCircle, color: 'text-blue-600', 
bgColor: 'bg-blue-50 dark:bg-blue-950/30', borderColor: 
'border-blue-200 dark:border-blue-800', label: 'ماسنجر' },
apps\admin\app\(agent)\agent-ai-conversations\page.tsx:91:  
instagram: { icon: Instagram, color: 'text-pink-600', 
bgColor: 'bg-pink-50 dark:bg-pink-950/30', borderColor: 
'border-pink-200 dark:border-pink-800', label: 'انستغرام' },
apps\admin\app\(agent)\agent-ai-conversations\page.tsx:92:  
telegram: { icon: Send, color: 'text-sky-600', bgColor: 
'bg-sky-50 dark:bg-sky-950/30', borderColor: 'border-sky-200 
dark:border-sky-800', label: 'تليجرام' },
apps\admin\app\(agent)\agent-ai-conversations\page.tsx:116:  
  case 'read': return <CheckCheck className="h-3.5 w-3.5 
text-blue-500" />
apps\admin\app\(agent)\agent-ai-conversations\page.tsx:319:  
          isConnected ? 'bg-emerald-50 text-emerald-600' : 
'bg-amber-50 text-amber-600'
apps\admin\app\(agent)\agent-ai-conversations\page.tsx:419:  
                      {conv.auth_status === 'authenticated' 
&& <Shield className="h-3.5 w-3.5 text-emerald-500 shrink-0" 
/>}
apps\admin\app\(agent)\agent-ai-conversations\page.tsx:434:  
                      <Badge variant="outline" 
className="bg-emerald-50 text-emerald-700 border-emerald-200 
text-[10px] px-1.5">نشطة</Badge>
apps\admin\app\(agent)\agent-ai-conversations\page.tsx:483:  
                    {selectedConversation.auth_status === 
'authenticated' && <Shield className="h-4 w-4 
text-emerald-500" />}
apps\admin\app\(agent)\agent-ai-conversations\page.tsx:510:  
                          <div className="bg-amber-50 
dark:bg-amber-950/30 border border-amber-200 rounded-lg px-4 
py-2 max-w-md text-center">
apps\admin\app\(agent)\agent-ai-conversations\page.tsx:511:  
                            <p className="text-xs 
font-medium text-amber-600 mb-0.5">ملاحظة داخلية</p>
apps\admin\app\(agent)\agent-dashboard\agent-dashboard-conten
t.tsx:83:            <div className="flex items-center gap-2 
rounded-lg bg-blue-100 dark:bg-blue-900/20 px-4 py-2 
text-blue-700 dark:text-blue-300">
apps\admin\app\(agent)\agent-dashboard\agent-dashboard-conten
t.tsx:124:            <div className="text-2xl font-bold 
text-green-600">{stats.resolved_today}</div>
apps\admin\app\(agent)\agent-dashboard\agent-dashboard-conten
t.tsx:135:            <div className="text-2xl font-bold 
text-red-600">{stats.sla_at_risk}</div>
apps\admin\app\(agent)\agent-dashboard\agent-dashboard-conten
t.tsx:206:                  <div className="h-3 w-3 
rounded-full bg-blue-500" />
apps\admin\app\(agent)\agent-dashboard\agent-dashboard-conten
t.tsx:213:                  <div className="h-3 w-3 
rounded-full bg-yellow-500" />
apps\admin\app\(agent)\agent-dashboard\agent-dashboard-conten
t.tsx:220:                  <div className="h-3 w-3 
rounded-full bg-orange-500" />
apps\admin\app\(agent)\agent-dashboard\agent-dashboard-conten
t.tsx:227:                  <div className="h-3 w-3 
rounded-full bg-green-500" />
apps\admin\app\(agent)\agent-extension-requests\page.tsx:230:
                return <Badge variant="outline" 
className="bg-amber-50 text-amber-700 border-amber-200">قيد 
الانتظار</Badge>
apps\admin\app\(agent)\agent-extension-requests\page.tsx:232:
                return <Badge variant="outline" 
className="bg-emerald-50 text-emerald-700 
border-emerald-200">موافق عليه</Badge>
apps\admin\app\(agent)\agent-extension-requests\page.tsx:234:
                return <Badge variant="outline" 
className="bg-red-50 text-red-700 
border-red-200">مرفوض</Badge>
apps\admin\app\(agent)\agent-extension-requests\page.tsx:245:
                return <AlertCircle className="h-5 w-5 
text-amber-500" />
apps\admin\app\(agent)\agent-extension-requests\page.tsx:247:
                return <CheckCircle2 className="h-5 w-5 
text-emerald-500" />
apps\admin\app\(agent)\agent-extension-requests\page.tsx:249:
                return <XCircle className="h-5 w-5 
text-red-500" />
apps\admin\app\(agent)\agent-extension-requests\page.tsx:414:
                            <div className="p-2 rounded-full 
bg-amber-100">
apps\admin\app\(agent)\agent-extension-requests\page.tsx:415:
                                <AlertCircle className="h-5 
w-5 text-amber-600" />
apps\admin\app\(agent)\agent-extension-requests\page.tsx:427:
                            <div className="p-2 rounded-full 
bg-emerald-100">
apps\admin\app\(agent)\agent-extension-requests\page.tsx:428:
                                <CheckCircle2 className="h-5 
w-5 text-emerald-600" />
apps\admin\app\(agent)\agent-extension-requests\page.tsx:440:
                            <div className="p-2 rounded-full 
bg-red-100">
apps\admin\app\(agent)\agent-extension-requests\page.tsx:441:
                                <XCircle className="h-5 w-5 
text-red-600" />
apps\admin\app\(agent)\agent-extension-requests\page.tsx:501:
                                                    ? 
"border-amber-200 bg-amber-50/30"
apps\admin\app\(agent)\agent-extension-requests\page.tsx:551:
                                                            
className="text-red-600 hover:text-red-700 hover:bg-red-50 
border-red-200"
apps\admin\app\(agent)\agent-tickets\[id]\page.tsx:623:      
                                          : 'bg-emerald-100 
text-emerald-700 dark:bg-emerald-900/30 
dark:text-emerald-300'
apps\admin\app\(agent)\agent-tickets\[id]\page.tsx:830:      
                              className="w-full 
justify-start bg-emerald-600 hover:bg-emerald-700 text-white"
apps\admin\app\(agent)\agent-tickets\[id]\page.tsx:858:      
                              className="w-full 
justify-start bg-purple-600 hover:bg-purple-700 text-white"
apps\admin\app\(agent)\agent-tickets\page.tsx:193:           
                         { value: 'open', label: 'مفتوحة', 
color: 'bg-blue-500' },
apps\admin\app\(agent)\agent-tickets\page.tsx:194:           
                         { value: 'in_progress', label: 'قيد 
المعالجة', color: 'bg-amber-500' },
apps\admin\app\(agent)\agent-tickets\page.tsx:195:           
                         { value: 'pending', label: 'معلقة', 
color: 'bg-orange-500' },
apps\admin\app\(agent)\agent-tickets\page.tsx:196:           
                         { value: 'resolved', label: 
'محلولة', color: 'bg-emerald-500' },
apps\admin\app\(agent)\live-chat\page.tsx:155:               
 <div className="absolute top-0 left-0 w-1 h-full 
bg-orange-500" />
apps\admin\app\(customer)\my-profile\page.tsx:178:           
         className="bg-blue-500/10 dark:bg-blue-500/20 
hover:bg-blue-500/20 dark:hover:bg-blue-500/30 rounded-lg 
p-3 text-center transition-colors"
apps\admin\app\(customer)\my-profile\page.tsx:180:           
         <div className="text-xl font-bold text-blue-600 
dark:text-blue-400">{ticketStats.open}</div>
apps\admin\app\(customer)\my-profile\page.tsx:185:           
         className="bg-green-500/10 dark:bg-green-500/20 
hover:bg-green-500/20 dark:hover:bg-green-500/30 rounded-lg 
p-3 text-center transition-colors"
apps\admin\app\(customer)\my-profile\page.tsx:187:           
         <div className="text-xl font-bold text-green-600 
dark:text-green-400">{ticketStats.closed}</div>
apps\admin\app\(customer)\my-tickets\new\page.tsx:583:       
                 ? 'bg-amber-50 dark:bg-amber-950/20 
border-amber-200 dark:border-amber-800' 
apps\admin\app\(customer)\my-tickets\new\page.tsx:589:       
                                 ? 'text-amber-600 
dark:text-amber-400' 
apps\admin\app\(customer)\my-tickets\new\page.tsx:596:       
                                     ? 'text-amber-900 
dark:text-amber-100' 
apps\admin\app\(customer)\my-tickets\new\page.tsx:604:       
                                 <p className="text-xs 
text-amber-700 dark:text-amber-300 mt-1">
apps\admin\app\(customer)\my-tickets\[id]\page.tsx:379:      
                                  className="w-full 
sm:w-auto h-7 border-amber-500 dark:border-amber-400 
bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 
dark:hover:bg-amber-950/50 text-xs text-amber-900 
dark:text-amber-200"
apps\admin\app\(customer)\my-tickets\[id]\page.tsx:451:      
                      <div className="flex items-center 
justify-center gap-2 py-2 text-amber-700 dark:text-amber-300 
bg-amber-50 dark:bg-amber-950/30 rounded px-3">
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:51:    color: 'text-green-600',
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:52:    bgColor: 'bg-green-50 dark:bg-green-950/30',
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:53:    barColor: 'bg-green-500',
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:58:    color: 'text-blue-600',
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:59:    bgColor: 'bg-blue-50 dark:bg-blue-950/30',
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:60:    barColor: 'bg-blue-500',
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:65:    color: 'text-pink-600',
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:66:    bgColor: 'bg-pink-50 dark:bg-pink-950/30',
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:67:    barColor: 'bg-pink-500',
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:72:    color: 'text-sky-600',
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:73:    bgColor: 'bg-sky-50 dark:bg-sky-950/30',
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:74:    barColor: 'bg-sky-500',
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:186:        <Card className="bg-gradient-to-br 
from-blue-500/10 to-transparent border-blue-200/50">
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:191:                <p className="text-3xl font-bold 
text-blue-600 mt-1">
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:195:              <MessageSquare className="h-10 
w-10 text-blue-500/40" />
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:200:        <Card className="bg-gradient-to-br 
from-emerald-500/10 to-transparent border-emerald-200/50">
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:205:                <p className="text-3xl font-bold 
text-emerald-600 mt-1">
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:209:              <Activity className="h-10 w-10 
text-emerald-500/40" />
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:214:        <Card className="bg-gradient-to-br 
from-amber-500/10 to-transparent border-amber-200/50">
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:219:                <p className="text-3xl font-bold 
text-amber-600 mt-1">
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:223:              <Users className="h-10 w-10 
text-amber-500/40" />
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:228:        <Card className="bg-gradient-to-br 
from-purple-500/10 to-transparent border-purple-200/50">
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:233:                <p className="text-3xl font-bold 
text-purple-600 mt-1">
apps\admin\app\(manager)\manager-ai-conversations\analytics\p
age.tsx:237:              <TrendingUp className="h-10 w-10 
text-purple-500/40" />
apps\admin\app\(manager)\manager-ai-conversations\components\
MessagingWindowIndicator.tsx:71:        <span 
className={cn('inline-flex items-center gap-1 text-[10px] 
text-emerald-600', className)} title="تليجرام — بدون قيود">
apps\admin\app\(manager)\manager-ai-conversations\components\
MessagingWindowIndicator.tsx:77:      <div 
className={cn('flex items-center gap-2 text-xs 
text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 px-2.5 
py-1.5 rounded-md', className)}>
apps\admin\app\(manager)\manager-ai-conversations\components\
MessagingWindowIndicator.tsx:100:    ? 'text-red-600 
bg-red-50 dark:bg-red-950/30 border-red-200'
apps\admin\app\(manager)\manager-ai-conversations\components\
MessagingWindowIndicator.tsx:102:      ? 'text-amber-600 
bg-amber-50 dark:bg-amber-950/30 border-amber-200'
apps\admin\app\(manager)\manager-ai-conversations\components\
MessagingWindowIndicator.tsx:103:      : 'text-emerald-600 
bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200'
apps\admin\app\(manager)\manager-ai-conversations\components\
MessagingWindowIndicator.tsx:105:  const barColor = 
!windowOpen ? 'bg-red-500' : isExpiring ? 'bg-amber-500' : 
'bg-emerald-500'
apps\admin\app\(manager)\manager-ai-conversations\components\
MessagingWindowIndicator.tsx:111:        
className={cn('inline-block h-2 w-2 rounded-full', 
!windowOpen ? 'bg-red-500' : isExpiring ? 'bg-amber-500' : 
'bg-emerald-500', className)}
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:368:        <div className="border-b 
bg-gradient-to-b from-green-50/50 to-white 
dark:from-green-950/10 dark:to-background">
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:369:          <div className="px-3 py-2 
border-b bg-green-100/50 dark:bg-green-950/30 flex 
items-center justify-between">
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:370:            <span className="text-xs 
font-semibold text-green-800 dark:text-green-300 flex 
items-center gap-1.5">
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:389:                <p 
className="text-[10px] font-medium text-blue-600 flex 
items-center gap-1">
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:395:                    <span 
className="text-[10px] font-mono bg-blue-100 
dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 px-1.5 
py-0.5 rounded shrink-0">
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:402:                      className="h-7 
text-sm border-blue-200"
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:418:                    <span 
className="text-[10px] font-mono bg-green-100 
dark:bg-green-900/30 text-green-700 dark:text-green-400 
px-1.5 py-0.5 rounded shrink-0">
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:456:                <p 
className="text-[10px] font-medium text-green-700 
dark:text-green-400 flex items-center gap-1">
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:494:              className="w-full h-8 
text-sm gap-1.5 bg-green-600 hover:bg-green-700"
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:503:              <p 
className="text-[9px] text-amber-600 text-center">
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:514:          <div className="px-3 py-1.5 
text-xs font-semibold text-amber-700 bg-amber-50 
dark:bg-amber-950/30 flex items-center justify-between">
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:525:              <Loader2 className="h-4 
w-4 animate-spin text-amber-600" />
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:553:                  
className="text-[10px] text-blue-600 hover:underline"
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:583:                          ? 
'opacity-50 cursor-not-allowed bg-red-50/30'
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:585:                            ? 
'hover:bg-green-50/80 dark:hover:bg-green-950/20 
bg-green-50/30'
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:586:                            : 
'hover:bg-amber-50/80 dark:hover:bg-amber-950/20'
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:593:                            <Badge 
variant="outline" className="text-[8px] h-4 px-1 
bg-green-100 text-green-700 border-green-300">
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:604:                          {hasError 
&& <AlertTriangle className="h-3 w-3 text-red-500" />}
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:605:                          {!hasError 
&& hasWarning && <Info className="h-3 w-3 text-amber-500" />}
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:606:                          {!hasError 
&& !hasWarning && <CheckCircle className="h-3 w-3 
text-emerald-500" />}
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:629:                        <p 
className="text-[9px] text-red-500 
mt-0.5">{v.errors[0]?.message_ar}</p>
apps\admin\app\(manager)\manager-ai-conversations\components\
TemplatePicker.tsx:632:                        <p 
className="text-[9px] text-amber-600 
mt-0.5">{v.warnings[0]?.message_ar}</p>
apps\admin\app\(manager)\manager-ai-conversations\templates\p
age.tsx:66:  whatsapp: { icon: Phone, label: 'واتساب', 
color: 'text-green-600' },
apps\admin\app\(manager)\manager-ai-conversations\templates\p
age.tsx:67:  messenger: { icon: MessageCircle, label: 
'ماسنجر', color: 'text-blue-600' },
apps\admin\app\(manager)\manager-ai-conversations\templates\p
age.tsx:68:  instagram: { icon: Instagram, label: 
'انستغرام', color: 'text-pink-600' },
apps\admin\app\(manager)\manager-ai-conversations\templates\p
age.tsx:69:  telegram: { icon: Send, label: 'تليجرام', 
color: 'text-sky-600' },
apps\admin\app\(manager)\manager-ai-conversations\templates\p
age.tsx:83:  blue: 'bg-blue-100 text-blue-700 
border-blue-200',
apps\admin\app\(manager)\manager-ai-conversations\templates\p
age.tsx:84:  amber: 'bg-amber-100 text-amber-700 
border-amber-200',
apps\admin\app\(manager)\manager-ai-conversations\templates\p
age.tsx:85:  sky: 'bg-sky-100 text-sky-700 border-sky-200',
apps\admin\app\(manager)\manager-ai-conversations\templates\p
age.tsx:86:  red: 'bg-red-100 text-red-700 border-red-200',
apps\admin\app\(manager)\manager-ai-conversations\templates\p
age.tsx:87:  green: 'bg-green-100 text-green-700 
border-green-200',
apps\admin\app\(manager)\manager-ai-conversations\templates\p
age.tsx:88:  purple: 'bg-purple-100 text-purple-700 
border-purple-200',
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:13
7:    color: 'text-green-600',
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:13
8:    bgColor: 'bg-green-50 dark:bg-green-950/30',
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:13
9:    borderColor: 'border-green-200 dark:border-green-800',
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:14
4:    color: 'text-blue-600',
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:14
5:    bgColor: 'bg-blue-50 dark:bg-blue-950/30',
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:14
6:    borderColor: 'border-blue-200 dark:border-blue-800',
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:15
1:    color: 'text-pink-600',
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:15
2:    bgColor: 'bg-pink-50 dark:bg-pink-950/30',
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:15
3:    borderColor: 'border-pink-200 dark:border-pink-800',
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:15
8:    color: 'text-sky-600',
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:15
9:    bgColor: 'bg-sky-50 dark:bg-sky-950/30',
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:16
0:    borderColor: 'border-sky-200 dark:border-sky-800',
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:19
6:      return <CheckCheck className="h-3.5 w-3.5 
text-blue-500" />
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:98
8:                ? 'bg-emerald-100 text-emerald-700 
dark:bg-emerald-950 dark:text-emerald-400'
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:98
9:                : 'bg-amber-100 text-amber-700 
dark:bg-amber-950 dark:text-amber-400'
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:10
78:                    isEnabled ? 'bg-emerald-500' : 
'bg-gray-300'
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:12
58:                        <Badge variant="outline" 
className="bg-blue-50 text-blue-700 border-blue-200 
text-[10px] px-1.5 gap-0.5">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:12
82:                        <Badge variant="outline" 
className="bg-emerald-50 text-emerald-700 border-emerald-200 
text-[10px] px-1.5">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:13
70:                          <Shield className="h-4 w-4 
text-emerald-500" />
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:13
76:                          <Badge variant="outline" 
className="bg-emerald-50 text-emerald-700 border-emerald-200 
text-xs">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:13
84:                          <Badge variant="outline" 
className="bg-blue-50 text-blue-700 border-blue-200 text-xs 
gap-1">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:14
18:                        className="gap-1.5 
text-emerald-700 border-emerald-300 hover:bg-emerald-50"
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:14
29:                        className="gap-1.5 text-blue-700 
border-blue-300 hover:bg-blue-50"
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:14
50:                      className="gap-1.5 text-amber-700 
border-amber-300 hover:bg-amber-50"
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:14
63:                        className="gap-1.5 
text-emerald-700 border-emerald-300 hover:bg-emerald-50"
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:14
79:                  className="px-4 py-2.5 bg-amber-50 
dark:bg-amber-950/30 border-b border-amber-200 
dark:border-amber-800 flex items-center justify-between 
cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-950/50 
transition-colors"
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:14
86:                    <Ticket className="h-4 w-4 
text-amber-600" />
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:14
87:                    <span className="text-sm font-medium 
text-amber-800 dark:text-amber-300">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:14
90:                    <span className="text-xs 
text-amber-600 dark:text-amber-400 truncate max-w-[200px]">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:14
94:                  <span className="text-xs 
text-amber-500">عرض التذكرة ←</span>
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:15
73:                              <div 
className="bg-violet-50 dark:bg-violet-950/30 border 
border-violet-200 dark:border-violet-800 rounded-lg px-4 
py-2.5 max-w-lg text-center">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:15
75:                                  <Megaphone 
className="h-3 w-3 text-violet-600" />
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:15
76:                                  <span 
className="text-[10px] font-medium text-violet-600">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:15
93:                              <div className="bg-amber-50 
dark:bg-amber-950/30 border border-amber-200 
dark:border-amber-800 rounded-lg px-4 py-2 max-w-md 
text-center">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:15
95:                                  <PenLine className="h-3 
w-3 text-amber-600" />
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:15
96:                                  <span 
className="text-[10px] font-medium text-amber-600">ملاحظة 
داخلية</span>
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:16
49:                                      {msg.feedback === 
'positive' ? <ThumbsUp className="h-3 w-3 text-emerald-500" 
/> : <ThumbsDown className="h-3 w-3 text-amber-500" />}
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:16
57:                                        className="p-0.5 
rounded hover:bg-emerald-100 dark:hover:bg-emerald-950 
transition-colors"
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:16
60:                                        <ThumbsUp 
className="h-3 w-3 text-muted-foreground 
hover:text-emerald-600" />
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:16
65:                                        className="p-0.5 
rounded hover:bg-amber-100 dark:hover:bg-amber-950 
transition-colors"
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:16
68:                                        <ThumbsDown 
className="h-3 w-3 text-muted-foreground 
hover:text-amber-600" />
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:16
96:                          <User className="h-4 w-4 
text-blue-600" />
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:16
97:                          <span className="text-xs 
font-medium text-blue-600">رد مباشر للعميل (وضع 
التولي)</span>
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:17
01:                          <div className="flex 
items-start gap-2 p-2.5 rounded-md bg-amber-50 
dark:bg-amber-950/20 border border-amber-200 mb-2">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:17
02:                            <AlertTriangle className="h-4 
w-4 text-amber-600 shrink-0 mt-0.5" />
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:17
03:                            <div className="text-xs 
text-amber-700 dark:text-amber-400">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:17
24:                                <p className="text-[10px] 
text-red-600 font-medium flex items-center gap-1">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:17
30:                                <p className="text-[10px] 
text-emerald-600 font-medium flex items-center gap-1">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:17
51:                                      ? "border-amber-300 
bg-amber-50/30 cursor-not-allowed"
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:17
53:                                        ? 
"border-amber-300 focus:border-amber-400"
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:17
54:                                        : 
"border-blue-200 focus:border-blue-400"
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:17
71:                                      ? hasTemplate ? 
"bg-green-600 hover:bg-green-700" : "bg-gray-400"
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:17
73:                                        ? "bg-amber-600 
hover:bg-amber-700"
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:17
74:                                        : "bg-blue-600 
hover:bg-blue-700"
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:17
91:                      <div className="border 
border-amber-200 rounded-lg p-2 bg-amber-50/50 
dark:bg-amber-950/10">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:17
92:                        <p className="text-[10px] 
text-amber-600 font-medium mb-1.5 flex items-center gap-1">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:18
55:                      <PenLine className="h-4 w-4 
text-amber-600" />
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:18
56:                      <span className="text-xs 
font-medium text-amber-600">إضافة ملاحظة داخلية</span>
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:19
84:                        <div className="bg-green-50 
dark:bg-green-950/30 rounded-lg p-2 text-center">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:19
85:                          <p className="text-lg font-bold 
text-green-600">{contactTemplateStats.total_messages}</p>
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:19
88:                        <div className="bg-blue-50 
dark:bg-blue-950/30 rounded-lg p-2 text-center">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:19
89:                          <p className="text-lg font-bold 
text-blue-600">{contactTemplateStats.delivered_count}</p>
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:19
92:                        <div className="bg-amber-50 
dark:bg-amber-950/30 rounded-lg p-2 text-center">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:19
93:                          <p className="text-lg font-bold 
text-amber-600">{contactTemplateStats.marketing_messages}</p>
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:19
96:                        <div className="bg-violet-50 
dark:bg-violet-950/30 rounded-lg p-2 text-center">
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:19
97:                          <p className="text-lg font-bold 
text-violet-600">{contactTemplateStats.broadcast_messages}</p
>
apps\admin\app\(manager)\manager-ai-conversations\page.tsx:20
41:              <Ticket className="h-5 w-5 text-amber-600" 
/>
apps\admin\app\(manager)\manager-analytics\chat\page.tsx:71: 
     color: "text-blue-500",
apps\admin\app\(manager)\manager-analytics\chat\page.tsx:78: 
     color: "text-green-500",
apps\admin\app\(manager)\manager-analytics\chat\page.tsx:85: 
     color: "text-purple-500",
apps\admin\app\(manager)\manager-analytics\chat\page.tsx:92: 
     color: "text-orange-500",
apps\admin\app\(manager)\manager-analytics\chat-agents\page.t
sx:113:            <UserCheck className="h-4 w-4 
text-green-500" />
apps\admin\app\(manager)\manager-analytics\chat-agents\page.t
sx:116:            <div className="text-2xl font-bold 
text-green-500">{totalAccepted}</div>
apps\admin\app\(manager)\manager-analytics\chat-agents\page.t
sx:124:            <UserX className="h-4 w-4 text-red-500" />
apps\admin\app\(manager)\manager-analytics\chat-agents\page.t
sx:127:            <div className="text-2xl font-bold 
text-red-500">{totalDeclined}</div>
apps\admin\app\(manager)\manager-analytics\chat-agents\page.t
sx:173:                    <div className="flex items-center 
gap-1 text-green-600">
apps\admin\app\(manager)\manager-analytics\chat-agents\page.t
sx:177:                    <div className="flex items-center 
gap-1 text-red-500">
apps\admin\app\(manager)\manager-analytics\feedback\page.tsx:
73:    ? "text-green-500" 
apps\admin\app\(manager)\manager-analytics\feedback\page.tsx:
75:      ? "text-yellow-500" 
apps\admin\app\(manager)\manager-analytics\feedback\page.tsx:
76:      : "text-red-500"
apps\admin\app\(manager)\manager-analytics\feedback\page.tsx:
129:            <ThumbsUp className="h-4 w-4 text-green-500" 
/>
apps\admin\app\(manager)\manager-analytics\feedback\page.tsx:
132:            <div className="text-2xl font-bold 
text-green-500">
apps\admin\app\(manager)\manager-analytics\feedback\page.tsx:
142:            <ThumbsDown className="h-4 w-4 text-red-500" 
/>
apps\admin\app\(manager)\manager-analytics\feedback\page.tsx:
145:            <div className="text-2xl font-bold 
text-red-500">
apps\admin\app\(manager)\manager-analytics\feedback\page.tsx:
168:            <ThumbsDown className="h-4 w-4 text-red-500" 
/>
apps\admin\app\(manager)\manager-analytics\feedback\page.tsx:
181:                  className="p-3 rounded-lg border 
border-red-200 bg-red-50/50 dark:bg-red-950/20"
apps\admin\app\(manager)\manager-analytics\page.tsx:180:     
           isPositive ? 'text-emerald-600' : 'text-rose-600'
apps\admin\app\(manager)\manager-analytics\page.tsx:252:     
               <Card className="bg-gradient-to-br 
from-blue-500/10 to-transparent border-blue-200/50">
apps\admin\app\(manager)\manager-analytics\page.tsx:257:     
                               <p className="mt-1 text-2xl 
font-bold text-blue-600">{data.kpis?.total_tickets ?? 0}</p>
apps\admin\app\(manager)\manager-analytics\page.tsx:260:     
                           <div className="rounded-xl 
bg-blue-100 p-3 dark:bg-blue-900/30">
apps\admin\app\(manager)\manager-analytics\page.tsx:261:     
                               <BarChart3 className="h-4 w-4 
text-blue-600" />
apps\admin\app\(manager)\manager-analytics\page.tsx:269:     
               <Card className="bg-gradient-to-br 
from-amber-500/10 to-transparent border-amber-200/50">
apps\admin\app\(manager)\manager-analytics\page.tsx:274:     
                               <p className="mt-1 text-2xl 
font-bold text-amber-600">{data.kpis?.avg_response_time ?? 
'-'}</p>
apps\admin\app\(manager)\manager-analytics\page.tsx:277:     
                           <div className="rounded-xl 
bg-amber-100 p-3 dark:bg-amber-900/30">
apps\admin\app\(manager)\manager-analytics\page.tsx:278:     
                               <Clock className="h-4 w-4 
text-amber-600" />
apps\admin\app\(manager)\manager-analytics\page.tsx:286:     
               <Card className="bg-gradient-to-br 
from-emerald-500/10 to-transparent border-emerald-200/50">
apps\admin\app\(manager)\manager-analytics\page.tsx:291:     
                               <p className="mt-1 text-2xl 
font-bold 
text-emerald-600">{data.kpis?.first_contact_resolution ?? 
0}%</p>
apps\admin\app\(manager)\manager-analytics\page.tsx:294:     
                           <div className="rounded-xl 
bg-emerald-100 p-3 dark:bg-emerald-900/30">
apps\admin\app\(manager)\manager-analytics\page.tsx:295:     
                               <Target className="h-4 w-4 
text-emerald-600" />
apps\admin\app\(manager)\manager-analytics\page.tsx:303:     
               <Card className="bg-gradient-to-br 
from-purple-500/10 to-transparent border-purple-200/50">
apps\admin\app\(manager)\manager-analytics\page.tsx:308:     
                               <p className="mt-1 text-2xl 
font-bold text-purple-600">{data.kpis?.csat_score ?? 0}</p>
apps\admin\app\(manager)\manager-analytics\page.tsx:311:     
                           <div className="rounded-xl 
bg-purple-100 p-3 dark:bg-purple-900/30">
apps\admin\app\(manager)\manager-analytics\page.tsx:312:     
                               <CheckCircle2 className="h-4 
w-4 text-purple-600" />
apps\admin\app\(manager)\manager-analytics\page.tsx:401:     
                                   <div className="h-3 w-3 
rounded-full bg-emerald-500" />
apps\admin\app\(manager)\manager-analytics\page.tsx:404:     
                                       <p className="text-xl 
font-bold text-emerald-600">{data.sla_compliance?.met ?? 
0}</p>
apps\admin\app\(manager)\manager-analytics\page.tsx:408:     
                                   <div className="h-3 w-3 
rounded-full bg-rose-500" />
apps\admin\app\(manager)\manager-analytics\page.tsx:411:     
                                       <p className="text-xl 
font-bold text-rose-600">{data.sla_compliance?.breached ?? 
0}</p>
apps\admin\app\(manager)\manager-analytics\page.tsx:522:     
                                           member.csat_score 
>= 4.5 ? 'text-emerald-600' :
apps\admin\app\(manager)\manager-analytics\page.tsx:523:     
                                           member.csat_score 
>= 4 ? 'text-amber-600' : 'text-rose-600'
apps\admin\app\(manager)\manager-analytics\page.tsx:530:     
                                           member.fcr_rate 
>= 80 ? 'text-emerald-600' :
apps\admin\app\(manager)\manager-analytics\page.tsx:531:     
                                           member.fcr_rate 
>= 60 ? 'text-amber-600' : 'text-rose-600'
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:87:    whatsapp: { label: "واتساب", icon: <MessageSquare 
className="h-4 w-4" />, color: "bg-green-500" },
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:88:    messenger: { label: "ماسنجر", icon: <MessageSquare 
className="h-4 w-4" />, color: "bg-blue-500" },
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:89:    instagram: { label: "انستجرام", icon: 
<MessageSquare className="h-4 w-4" />, color: "bg-pink-500" 
},
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:90:    telegram: { label: "تليجرام", icon: <Send 
className="h-4 w-4" />, color: "bg-sky-500" },
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:215:                            <div className="p-2 
rounded-lg bg-blue-500/10">
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:216:                                <Send className="h-5 
w-5 text-blue-500" />
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:229:                            <div className="p-2 
rounded-lg bg-green-500/10">
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:230:                                <CheckCircle 
className="h-5 w-5 text-green-500" />
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:243:                            <div className="p-2 
rounded-lg bg-red-500/10">
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:244:                                <XCircle 
className="h-5 w-5 text-red-500" />
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:270:                            <CheckCircle 
className="h-8 w-8 mx-auto mb-2 text-green-500" />
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:280:                            <Eye className="h-8 w-8 
mx-auto mb-2 text-blue-500" />
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:438:                                                
<CheckCircle className="h-4 w-4 text-green-500" />
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:445:                                                    
<TrendingUp className="h-4 w-4 text-green-500" />
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:447:                                                    
<TrendingUp className="h-4 w-4 text-yellow-500" />
apps\admin\app\(manager)\manager-broadcasts\analytics\page.ts
x:449:                                                    
<TrendingDown className="h-4 w-4 text-red-500" />
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:114:
    { id: "whatsapp", label: "واتساب", color: "bg-green-500" 
},
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:115:
    { id: "messenger", label: "ماسنجر", color: "bg-blue-500" 
},
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:116:
    { id: "instagram", label: "انستجرام", color: 
"bg-pink-500" },
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:117:
    { id: "telegram", label: "تليجرام", color: "bg-sky-500" 
},
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:748:
                                complete && !active && 
"border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 
cursor-pointer hover:shadow-sm",
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:756:
                                complete && !active && 
"bg-emerald-500 text-white",
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:765:
                                complete && !active && 
"text-emerald-700 dark:text-emerald-400",
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:775:
                                complete && !active && 
"bg-emerald-500 text-white",
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:897:
                                                             
           <span className="text-green-600 
font-medium">{product.sale_price}</span>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1093
:                                                    <p 
className="text-xs text-amber-600 flex items-center gap-1">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1165
:                                <div className="space-y-2 
p-3 rounded-lg border border-green-200 bg-green-50/50 
dark:bg-green-950/10">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1167
:                                        <AlertTriangle 
className="h-3.5 w-3.5 text-green-700" />
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1168
:                                        <Label 
className="text-xs font-medium text-green-700">قالب واتساب 
(للمستلمين خارج النافذة)</Label>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1170
:                                    <div 
className="text-[10px] text-green-600 space-y-1">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1183
:                                        <p 
className="text-green-700 font-medium">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1215
:                                        <SelectTrigger 
className="text-sm border-green-200" dir="ltr">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1249
:                                                        
{hasError && <span className="text-[9px] text-red-500 
mr-1">غير متوافق</span>}
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1295
:                                                    <p 
className="text-[10px] text-red-600 flex items-center gap-1">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1300
:                                                    <p 
className="text-[10px] text-emerald-600 flex items-center 
gap-1">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1310
:                                                            
    w.severity === 'warning' ? "text-amber-700 bg-amber-50 
dark:bg-amber-950/20" : "text-blue-600 bg-blue-50 
dark:bg-blue-950/20"
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1320
:                                                    <div 
className="rounded-lg border border-amber-300 bg-amber-50/70 
dark:bg-amber-950/20 p-2.5 space-y-1">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1321
:                                                        <p 
className="text-[10px] font-semibold text-amber-700 flex 
items-center gap-1">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1325
:                                                        <p 
className="text-[10px] text-amber-600/90">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1329
:                                                        <p 
className="text-[10px] text-amber-600/70">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1352
:                                                            
<p className="text-[9px] text-green-700 font-medium">معاينة 
ما سيراه العميل:</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1382
:                                                        
<div className="space-y-2 pt-1 border-t border-green-200">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1383
:                                                            
<p className="text-[10px] font-medium text-green-700">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1401
:                                                            
                <span className="shrink-0 text-[10px] 
font-mono bg-green-100 text-green-700 px-1.5 py-0.5 rounded 
w-10 text-center">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1427
:                                                            
                    <SelectTrigger className="text-xs h-7 
border-green-200 flex-1">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1458
:                                                            
                        className="text-xs h-7 
border-green-200"
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1462
:                                                            
                    <p className={cn("text-[9px]", 
currentValue.length > 900 ? "text-amber-600" : 
"text-muted-foreground")}>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1470
:                                                            
                <p className="text-[9px] text-amber-600 
mr-12">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1475
:                                                            
                <p className="text-[9px] text-amber-600 
mr-12">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1481
:                                                            
                <p className="text-[9px] text-amber-600 
mr-12">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1499
:                                                            
<p className="text-[9px] text-green-600/70 bg-green-50 
rounded px-2 py-1">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1509
:                                        <p 
className="text-[10px] text-amber-600 flex items-center 
gap-1">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1524
:                                            
className="gap-1.5 border-violet-200 text-violet-700 
hover:bg-violet-50 h-7 text-xs"
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1544
:                                                    
className="px-2 py-1 rounded-md bg-violet-50 border 
border-violet-200 text-xs text-violet-700 
hover:bg-violet-100 transition-colors"
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1567
:                                                    
<Sparkles className="h-3.5 w-3.5 text-violet-600" />
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1584
:                                                
className="border-violet-200"
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1589
:                                            <p 
className="text-[10px] text-violet-600 bg-violet-50 
dark:bg-violet-950/20 rounded px-2 py-1.5">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1623
:                                        className="gap-1.5 
border-violet-200 text-violet-700 hover:bg-violet-50 w-full"
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1643
:                                            
className="gap-1.5 border-violet-200 text-violet-700 
hover:bg-violet-50"
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1666
:                                <div className="space-y-3 
p-4 rounded-lg border border-violet-200 bg-violet-50/50 
dark:bg-violet-950/10">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1667
:                                    <p className="text-xs 
font-semibold text-violet-700 flex items-center gap-1.5">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1673
:                                            <p 
className="text-[10px] font-medium text-violet-600">نسخ 
بديلة:</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1677
:                                                    
className="w-full text-right p-2 rounded-md bg-white 
dark:bg-gray-900 border border-violet-100 text-xs 
hover:border-violet-300 transition-colors"
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1690
:                                            <p 
className="text-[10px] font-medium 
text-violet-600">اقتراحات:</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1692
:                                                <p key={i} 
className="text-xs text-violet-700">• {s}</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1698
:                                            <p 
className="text-[10px] font-medium text-violet-600">رؤى 
وتحليلات:</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1700
:                                                <p key={i} 
className="text-xs text-violet-700">💡 {ins}</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1914
:                                                <Badge 
variant="secondary" className="text-[9px] px-1 py-0 
bg-violet-100 text-violet-700 border-0">AI</Badge>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1933
:                                    <div className="p-4 
rounded-lg bg-red-50/70 dark:bg-red-950/20 border 
border-red-300 text-right space-y-2">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1935
:                                            <AlertTriangle 
className="h-4 w-4 text-red-600 shrink-0" />
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1936
:                                            <p 
className="text-xs font-bold text-red-700">تنبيه: لم يتم 
اختيار قالب واتساب</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1938
:                                        <p 
className="text-xs text-red-600">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1945
:                                            
className="text-xs border-red-300 text-red-700 
hover:bg-red-100"
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1960
:                                        <div className="p-3 
rounded-lg bg-blue-50/70 dark:bg-blue-950/20 border 
border-blue-200 text-right space-y-1">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1961
:                                            <p 
className="text-xs font-medium text-blue-700 flex 
items-center gap-1.5">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1966
:                                                    <p 
className="text-lg font-bold 
text-blue-700">{previewSummary.requires_template}</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1967
:                                                    <p 
className="text-[9px] text-blue-600">رسالة مدفوعة</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1970
:                                                    <p 
className="text-lg font-bold 
text-blue-700">~{costPerMsg.toFixed(3)}</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1971
:                                                    <p 
className="text-[9px] text-blue-600">ر.س/رسالة ({isMarketing 
? 'تسويقي' : 'خدمي'})</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1974
:                                                    <p 
className="text-lg font-bold 
text-blue-700">~{totalCost.toFixed(2)}</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1975
:                                                    <p 
className="text-[9px] text-blue-600">ر.س تقدير إجمالي</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1978
:                                            <p 
className="text-[9px] text-blue-500">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1989
:                                        className="p-4 
rounded-lg bg-green-50/50 dark:bg-green-950/10 border 
border-green-200 hover:bg-green-50 transition-colors 
text-right group"
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1993
:                                            <p 
className="text-xs text-green-700 font-medium">قالب 
واتساب</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:1995
:                                        <p 
className="font-mono text-sm font-semibold text-green-800" 
dir="ltr">{draft.message_template_id}</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2012
:                                        <p 
className="text-[10px] text-green-600 mt-1">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2054
:                                            <div 
className="p-3 rounded-md bg-emerald-50 
dark:bg-emerald-950/30 border border-emerald-200 
dark:border-emerald-800 text-center">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2055
:                                                <p 
className="text-2xl font-bold text-emerald-700 
dark:text-emerald-400">{previewSummary.free_messages}</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2056
:                                                <p 
className="text-xs text-emerald-600 
dark:text-emerald-500">رسائل مجانية (نافذة مفتوحة)</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2058
:                                            <div 
className="p-3 rounded-md bg-amber-50 dark:bg-amber-950/30 
border border-amber-200 dark:border-amber-800 text-center">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2059
:                                                <p 
className="text-2xl font-bold text-amber-700 
dark:text-amber-400">{previewSummary.requires_template}</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2060
:                                                <p 
className="text-xs text-amber-600 dark:text-amber-500">تتطلب 
قالب مدفوع (نافذة منتهية)</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2064
:                                            <div 
className="p-3 rounded-md bg-blue-50 dark:bg-blue-950/20 
border border-blue-200 space-y-1">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2065
:                                                <p 
className="text-xs font-medium text-blue-700 flex 
items-center gap-1.5">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2068
:                                                <p 
className="text-sm font-bold text-blue-800">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2071
:                                                <p 
className="text-[10px] text-blue-600">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2074
:                                                <p 
className="text-[9px] text-blue-500/70">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2080
:                                            <div 
className="flex items-start gap-2 p-3 rounded-md bg-amber-50 
dark:bg-amber-950/20 border border-amber-200">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2081
:                                                
<AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 
mt-0.5" />
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2082
:                                                <div 
className="text-xs text-amber-700 dark:text-amber-400">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2108
:                                                            
    <span className="text-emerald-600">{stats.total - 
stats.requires_template} مجاني</span>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2110
:                                                            
        <span className="text-amber-600 mr-2"> • 
{stats.requires_template} قالب</span>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2127
:                                            
className="gap-1.5 border-violet-200 text-violet-700 
hover:bg-violet-50 w-full"
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2144
:                                            <div 
className="p-3 rounded-lg border border-violet-200 
bg-violet-50/50 dark:bg-violet-950/10 space-y-1.5">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2145
:                                                <p 
className="text-xs font-semibold text-violet-700 flex 
items-center gap-1">
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2149
:                                                    <p 
key={i} className="text-xs text-violet-700">💡 {ins}</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2153
:                                                        <p 
className="text-xs font-semibold text-violet-700 
mt-2">توصيات:</p>
apps\admin\app\(manager)\manager-broadcasts\new\page.tsx:2155
:                                                            
<p key={i} className="text-xs text-violet-700">• {s}</p>
apps\admin\app\(manager)\manager-broadcasts\[broadcastId]\pag
e.tsx:493:                        <div className="flex 
items-center gap-1 text-[10px] text-emerald-600">
apps\admin\app\(manager)\manager-broadcasts\[broadcastId]\pag
e.tsx:520:                            <div className="p-2 
rounded-lg bg-green-500/10">
apps\admin\app\(manager)\manager-broadcasts\[broadcastId]\pag
e.tsx:521:                                <Send 
className="h-5 w-5 text-green-500" />
apps\admin\app\(manager)\manager-broadcasts\[broadcastId]\pag
e.tsx:534:                            <div className="p-2 
rounded-lg bg-blue-500/10">
apps\admin\app\(manager)\manager-broadcasts\[broadcastId]\pag
e.tsx:535:                                <Mail 
className="h-5 w-5 text-blue-500" />
apps\admin\app\(manager)\manager-broadcasts\[broadcastId]\pag
e.tsx:548:                            <div className="p-2 
rounded-lg bg-amber-500/10">
apps\admin\app\(manager)\manager-broadcasts\[broadcastId]\pag
e.tsx:549:                                <SkipForward 
className="h-5 w-5 text-amber-500" />
apps\admin\app\(manager)\manager-broadcasts\[broadcastId]\pag
e.tsx:562:                            <div className="p-2 
rounded-lg bg-red-500/10">
apps\admin\app\(manager)\manager-broadcasts\[broadcastId]\pag
e.tsx:563:                                <AlertCircle 
className="h-5 w-5 text-red-500" />
apps\admin\app\(manager)\manager-broadcasts\[broadcastId]\pag
e.tsx:721:                                                   
             status === "skipped" ? "border-amber-300 
text-amber-700 bg-amber-50" : ""
apps\admin\app\(manager)\manager-broadcasts\[broadcastId]\pag
e.tsx:746:                                                   
             {parsed.icon === 'window' && <AlertTriangle 
className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />}
apps\admin\app\(manager)\manager-broadcasts\[broadcastId]\pag
e.tsx:747:                                                   
             {parsed.icon === 'platform' && <Info 
className="h-3.5 w-3.5 text-blue-500 shrink-0 mt-0.5" />}
apps\admin\app\(manager)\manager-broadcasts\[broadcastId]\pag
e.tsx:748:                                                   
             {parsed.icon === 'error' && <AlertCircle 
className="h-3.5 w-3.5 text-red-500 shrink-0 mt-0.5" />}
apps\admin\app\(manager)\manager-broadcasts\page.tsx:547:    
            <div className="fixed bottom-4 left-4 flex 
items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 
border border-emerald-200 text-emerald-700 text-[10px] 
shadow-sm">
apps\admin\app\(manager)\manager-contact-lists\import\page.ts
x:460:                            <CheckCircle 
className="h-6 w-6 text-green-500" />
apps\admin\app\(manager)\manager-contact-lists\import\page.ts
x:474:                            <div className="p-4 
bg-green-500/10 rounded-lg text-center">
apps\admin\app\(manager)\manager-contact-lists\import\page.ts
x:475:                                <p className="text-2xl 
font-bold text-green-600">{importResult.added_count}</p>
apps\admin\app\(manager)\manager-contact-lists\import\page.ts
x:478:                            <div className="p-4 
bg-yellow-500/10 rounded-lg text-center">
apps\admin\app\(manager)\manager-contact-lists\import\page.ts
x:479:                                <p className="text-2xl 
font-bold text-yellow-600">{importResult.skipped_count}</p>
apps\admin\app\(manager)\manager-conversations\page.tsx:84:  
  active: { label: 'نشطة', color: 'bg-emerald-500', 
textColor: 'text-emerald-600', bgLight: 'bg-emerald-50' },
apps\admin\app\(manager)\manager-conversations\page.tsx:85:  
  pending: { label: 'معلقة', color: 'bg-amber-500', 
textColor: 'text-amber-600', bgLight: 'bg-amber-50' },
apps\admin\app\(manager)\manager-conversations\page.tsx:438: 
               <Card className="bg-gradient-to-br 
from-blue-500/10 to-transparent border-blue-200/50">
apps\admin\app\(manager)\manager-conversations\page.tsx:443: 
                               <p className="text-2xl 
font-bold text-blue-600">{stats.total}</p>
apps\admin\app\(manager)\manager-conversations\page.tsx:445: 
                           <MessageCircle className="h-8 w-8 
text-blue-500/50" />
apps\admin\app\(manager)\manager-conversations\page.tsx:449: 
               <Card className="bg-gradient-to-br 
from-emerald-500/10 to-transparent border-emerald-200/50">
apps\admin\app\(manager)\manager-conversations\page.tsx:454: 
                               <p className="text-2xl 
font-bold text-emerald-600">{stats.active}</p>
apps\admin\app\(manager)\manager-conversations\page.tsx:456: 
                           <MessageSquare className="h-8 w-8 
text-emerald-500/50" />
apps\admin\app\(manager)\manager-conversations\page.tsx:460: 
               <Card className="bg-gradient-to-br 
from-amber-500/10 to-transparent border-amber-200/50">
apps\admin\app\(manager)\manager-conversations\page.tsx:465: 
                               <p className="text-2xl 
font-bold text-amber-600">{stats.pending}</p>
apps\admin\app\(manager)\manager-conversations\page.tsx:467: 
                           <Clock className="h-8 w-8 
text-amber-500/50" />
apps\admin\app\(manager)\manager-conversations\page.tsx:471: 
               <Card className="bg-gradient-to-br 
from-rose-500/10 to-transparent border-rose-200/50">
apps\admin\app\(manager)\manager-conversations\page.tsx:476: 
                               <p className="text-2xl 
font-bold text-rose-600">{stats.unread}</p>
apps\admin\app\(manager)\manager-conversations\page.tsx:479: 
                               <MessageSquare className="h-8 
w-8 text-rose-500/50" />
apps\admin\app\(manager)\manager-conversations\page.tsx:481: 
                                   <span className="absolute 
-top-1 -right-1 h-3 w-3 rounded-full bg-rose-500 
animate-pulse" />
apps\admin\app\(manager)\manager-conversations\page.tsx:758: 
                                                       <div 
className="flex items-center gap-2 px-4 py-2 rounded-full 
bg-blue-100 dark:bg-blue-900/30 border border-blue-200 
dark:border-blue-700">
apps\admin\app\(manager)\manager-conversations\page.tsx:759: 
                                                           
<Tag className="h-4 w-4 text-blue-600 dark:text-blue-400" />
apps\admin\app\(manager)\manager-conversations\page.tsx:760: 
                                                           
<span className="text-sm font-medium text-blue-700 
dark:text-blue-300">
apps\admin\app\(manager)\manager-conversations\page.tsx:798: 
                                                             
  ? 'bg-amber-100 dark:bg-amber-900/30 border-2 
border-amber-300 dark:border-amber-700'
apps\admin\app\(manager)\manager-conversations\page.tsx:804: 
                                                             
  <div className="flex items-center gap-1 mb-2 text-xs 
text-amber-700 dark:text-amber-400 font-medium">
apps\admin\app\(manager)\manager-conversations\page.tsx:829: 
                           <div className="p-4 border-t 
bg-amber-50/80 dark:bg-amber-900/20 shrink-0">
apps\admin\app\(manager)\manager-conversations\page.tsx:831: 
                                   <Lock className="h-4 w-4 
text-amber-600" />
apps\admin\app\(manager)\manager-conversations\page.tsx:832: 
                                   <span className="text-sm 
font-medium text-amber-700 dark:text-amber-400">
apps\admin\app\(manager)\manager-customers\components\Convert
ToUserDialog.tsx:25:  whatsapp: { icon: Phone, color: 
'text-green-600', label: 'واتساب' },
apps\admin\app\(manager)\manager-customers\components\Convert
ToUserDialog.tsx:26:  messenger: { icon: MessageCircle, 
color: 'text-blue-600', label: 'ماسنجر' },
apps\admin\app\(manager)\manager-customers\components\Convert
ToUserDialog.tsx:27:  instagram: { icon: Instagram, color: 
'text-pink-600', label: 'انستغرام' },
apps\admin\app\(manager)\manager-customers\components\Convert
ToUserDialog.tsx:28:  telegram: { icon: Send, color: 
'text-sky-600', label: 'تليجرام' },
apps\admin\app\(manager)\manager-customers\components\Custome
rDetailPanel.tsx:310:                  <div className="p-2 
rounded bg-green-50 dark:bg-green-950/30 text-center">
apps\admin\app\(manager)\manager-customers\components\Custome
rDetailPanel.tsx:311:                    <p 
className="font-bold text-base text-green-600">{detailData.te
mplateStats.delivered_count}</p>
apps\admin\app\(manager)\manager-customers\components\Custome
rDetailPanel.tsx:314:                  <div className="p-2 
rounded bg-amber-50 dark:bg-amber-950/30 text-center">
apps\admin\app\(manager)\manager-customers\components\Custome
rDetailPanel.tsx:315:                    <p 
className="font-bold text-base text-amber-600">{detailData.te
mplateStats.marketing_messages}</p>
apps\admin\app\(manager)\manager-customers\components\Custome
rDetailPanel.tsx:355:                  <div className="flex 
items-center justify-between p-2 rounded bg-blue-50 
dark:bg-blue-950/20 text-sm">
apps\admin\app\(manager)\manager-customers\components\Custome
rDetailPanel.tsx:357:                      <ShieldCheck 
className="h-3.5 w-3.5 text-blue-600" />
apps\admin\app\(manager)\manager-customers\components\Custome
rDetailPanel.tsx:360:                    <Badge 
variant="outline" className="text-[10px] text-blue-600 
border-blue-300">معتمد</Badge>
apps\admin\app\(manager)\manager-customers\components\Custome
rGuide.tsx:52:              <div className="flex gap-3 p-3 
rounded-lg bg-blue-50 dark:bg-blue-950/20">
apps\admin\app\(manager)\manager-customers\components\Custome
rGuide.tsx:69:              <div className="flex gap-3 p-3 
rounded-lg bg-green-50 dark:bg-green-950/20">
apps\admin\app\(manager)\manager-dashboard\manager-dashboard-
content.tsx:304:                  <div className="rounded-lg 
bg-blue-500/10 p-2">
apps\admin\app\(manager)\manager-dashboard\manager-dashboard-
content.tsx:305:                    <MapPin className="h-4 
w-4 text-blue-500" />
apps\admin\app\(manager)\manager-dashboard\manager-dashboard-
content.tsx:317:                              
className="h-full bg-blue-500 rounded-full"
apps\admin\app\(manager)\manager-dashboard\manager-dashboard-
content.tsx:323:                          <span 
className="text-sm font-bold text-blue-600 w-8 
text-left">{item.ticket_count}</span>
apps\admin\app\(manager)\manager-dashboard\manager-dashboard-
content.tsx:337:                  <div className="rounded-lg 
bg-emerald-500/10 p-2">
apps\admin\app\(manager)\manager-dashboard\manager-dashboard-
content.tsx:338:                    <Layers className="h-4 
w-4 text-emerald-500" />
apps\admin\app\(manager)\manager-dashboard\manager-dashboard-
content.tsx:350:                              
className="h-full bg-emerald-500 rounded-full"
apps\admin\app\(manager)\manager-dashboard\manager-dashboard-
content.tsx:356:                          <span 
className="text-sm font-bold text-emerald-600 w-8 
text-left">{item.ticket_count}</span>
apps\admin\app\(manager)\manager-escalations\page.tsx:81:    
        return { level: 'paused', label: 'متوقف', color: 
'bg-blue-500', textColor: 'text-blue-600', isOutsideHours: 
true }
apps\admin\app\(manager)\manager-escalations\page.tsx:86:    
if (effectiveHours < 0) return { level: 'breached', label: 
'تم الخرق', color: 'bg-rose-600', textColor: 
'text-rose-600', isOutsideHours: false }
apps\admin\app\(manager)\manager-escalations\page.tsx:87:    
if (effectiveHours < 1) return { level: 'critical', label: 
'حرج جداً', color: 'bg-rose-500', textColor: 
'text-rose-600', isOutsideHours: false }
apps\admin\app\(manager)\manager-escalations\page.tsx:88:    
if (effectiveHours < 4) return { level: 'high', label: 
'حرج', color: 'bg-orange-500', textColor: 'text-orange-600', 
isOutsideHours: false }
apps\admin\app\(manager)\manager-escalations\page.tsx:89:    
if (effectiveHours < 8) return { level: 'medium', label: 
'متوسط', color: 'bg-amber-500', textColor: 'text-amber-600', 
isOutsideHours: false }
apps\admin\app\(manager)\manager-escalations\page.tsx:90:    
return { level: 'low', label: 'منخفض', color: 
'bg-emerald-500', textColor: 'text-emerald-600', 
isOutsideHours: false }
apps\admin\app\(manager)\manager-escalations\page.tsx:95:    
manual: { label: 'يدوي', color: 'bg-blue-100 text-blue-700 
dark:bg-blue-900/30 dark:text-blue-300', icon: User },
apps\admin\app\(manager)\manager-escalations\page.tsx:96:    
sla_breach: { label: 'خرق SLA', color: 'bg-rose-100 
text-rose-700 dark:bg-rose-900/30 dark:text-rose-300', icon: 
Clock },
apps\admin\app\(manager)\manager-escalations\page.tsx:97:    
auto: { label: 'تلقائي', color: 'bg-amber-100 text-amber-700 
dark:bg-amber-900/30 dark:text-amber-300', icon: 
AlertTriangle }
apps\admin\app\(manager)\manager-escalations\page.tsx:103:   
 pending: { label: 'معلق', color: 'bg-amber-100 
text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' },
apps\admin\app\(manager)\manager-escalations\page.tsx:104:   
 in_progress: { label: 'قيد المعالجة', color: 'bg-blue-100 
text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' },
apps\admin\app\(manager)\manager-escalations\page.tsx:105:   
 resolved: { label: 'تم الحل', color: 'bg-emerald-100 
text-emerald-700 dark:bg-emerald-900/30 
dark:text-emerald-300' },
apps\admin\app\(manager)\manager-escalations\page.tsx:108:   
 open: { label: 'جديد', color: 'bg-blue-100 text-blue-700 
dark:bg-blue-900/30 dark:text-blue-300' },
apps\admin\app\(manager)\manager-escalations\page.tsx:316:   
                     <Card className="bg-gradient-to-br 
from-rose-500/10 to-transparent border-rose-200/50">
apps\admin\app\(manager)\manager-escalations\page.tsx:321:   
                                     <p className="text-2xl 
font-bold text-rose-600">{stats.slaBreaches}</p>
apps\admin\app\(manager)\manager-escalations\page.tsx:323:   
                                 <Clock className="h-8 w-8 
text-rose-500/50" />
apps\admin\app\(manager)\manager-escalations\page.tsx:334:   
                     <Card className="bg-gradient-to-br 
from-orange-500/10 to-transparent border-orange-200/50">
apps\admin\app\(manager)\manager-escalations\page.tsx:339:   
                                     <p className="text-2xl 
font-bold text-orange-600">{stats.manualEscalations}</p>
apps\admin\app\(manager)\manager-escalations\page.tsx:341:   
                                 <TrendingUp className="h-8 
w-8 text-orange-500/50" />
apps\admin\app\(manager)\manager-escalations\page.tsx:352:   
                     <Card className="bg-gradient-to-br 
from-red-500/10 to-transparent border-red-200/50">
apps\admin\app\(manager)\manager-escalations\page.tsx:357:   
                                     <p className="text-2xl 
font-bold text-red-600">{stats.critical}</p>
apps\admin\app\(manager)\manager-escalations\page.tsx:359:   
                                 <Shield className="h-8 w-8 
text-red-500/50" />
apps\admin\app\(manager)\manager-escalations\page.tsx:425:   
                             <CheckCircle2 className="mb-4 
h-12 w-12 text-emerald-500/50" />
apps\admin\app\(manager)\manager-escalations\page.tsx:426:   
                             <p className="font-medium 
text-emerald-600">لا توجد تصعيدات</p>
apps\admin\app\(manager)\manager-escalations\page.tsx:450:   
                                             urgency.level 
=== 'critical' || urgency.level === 'breached' ? 
'bg-rose-50/50 dark:bg-rose-900/10' : ''
apps\admin\app\(manager)\manager-escalations\page.tsx:531:   
                                                 <Badge 
variant="outline" className="border-orange-300 
text-orange-600">
apps\admin\app\(manager)\manager-instagram-settings\page.tsx:
250:                        <Instagram className="h-6 w-6 
text-pink-600" />
apps\admin\app\(manager)\manager-instagram-settings\page.tsx:
261:                        className={`gap-1 
${config.is_enabled ? "bg-gradient-to-r from-purple-500 
to-pink-500" : ""}`}
apps\admin\app\(manager)\manager-instagram-settings\page.tsx:
437:                                <Heart className="h-5 
w-5 text-pink-500" />
apps\admin\app\(manager)\manager-instagram-settings\page.tsx:
507:                                    <Image 
className="h-5 w-5 text-purple-500" />
apps\admin\app\(manager)\manager-instagram-settings\page.tsx:
819:                                                    
className="text-pink-600 hover:underline inline-flex 
items-center gap-1"
apps\admin\app\(manager)\manager-instagram-settings\page.tsx:
856:                                <div className="flex 
items-center gap-3 p-4 border rounded-lg bg-gradient-to-r 
from-purple-50 to-pink-50 dark:from-purple-950/20 
dark:to-pink-950/20">
apps\admin\app\(manager)\manager-instagram-settings\page.tsx:
857:                                    <CheckCircle 
className="h-6 w-6 text-pink-500" />
apps\admin\app\(manager)\manager-messenger-settings\page.tsx:
231:                        <Facebook className="h-6 w-6 
text-blue-600" />
apps\admin\app\(manager)\manager-messenger-settings\page.tsx:
694:                                                    
className="text-blue-600 hover:underline inline-flex 
items-center gap-1"
apps\admin\app\(manager)\manager-messenger-settings\page.tsx:
733:                                    <CheckCircle 
className="h-6 w-6 text-green-500" />
apps\admin\app\(manager)\manager-products\manager-create-prod
uct-category-modal.tsx:334:                                  
  <FormItem className="flex items-center justify-between 
rounded-lg border p-3 border-amber-200 bg-amber-50/50">
apps\admin\app\(manager)\manager-products\manager-create-prod
uct-category-modal.tsx:336:                                  
          <Star className="h-4 w-4 text-amber-500" />
apps\admin\app\(manager)\manager-products\manager-create-prod
uct-modal.tsx:535:                                           
     <FormItem className="flex items-center justify-between 
rounded-lg border p-3 border-amber-200 bg-amber-50/50">
apps\admin\app\(manager)\manager-products\manager-create-prod
uct-modal.tsx:538:                                           
                 <Star className="h-4 w-4 text-amber-500" />
apps\admin\app\(manager)\manager-products\manager-edit-produc
t-category-modal.tsx:334:                                    
<FormItem className="flex items-center justify-between 
rounded-lg border p-3 border-amber-200 bg-amber-50/50">
apps\admin\app\(manager)\manager-products\manager-edit-produc
t-category-modal.tsx:336:                                    
        <Star className="h-4 w-4 text-amber-500" />
apps\admin\app\(manager)\manager-products\manager-edit-produc
t-modal.tsx:498:                                             
   <FormItem className="flex items-center justify-between 
rounded-lg border p-3 border-amber-200 bg-amber-50/50">
apps\admin\app\(manager)\manager-products\manager-edit-produc
t-modal.tsx:500:                                             
           <Star className="h-4 w-4 text-amber-500" />
apps\admin\app\(manager)\manager-products\page.tsx:244:      
                  <Star className="h-4 w-4 text-amber-500 
fill-amber-500" />
apps\admin\app\(manager)\manager-products\page.tsx:362:      
                  <Star className="h-4 w-4 text-amber-500 
fill-amber-500" />
apps\admin\app\(manager)\manager-services\page.tsx:218:      
                  <Star className="h-4 w-4 text-amber-500 
fill-amber-500" />
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:182: 
       if (rate >= 90) return 'text-emerald-600'
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:183: 
       if (rate >= 70) return 'text-amber-600'
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:184: 
       return 'text-red-600'
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:243: 
                               <div className="h-12 w-12 
rounded-full bg-blue-100 dark:bg-blue-950 flex items-center 
justify-center">
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:244: 
                                   <BarChart3 className="h-6 
w-6 text-blue-600" />
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:260: 
                               <div className="h-12 w-12 
rounded-full bg-blue-100 dark:bg-blue-950 flex items-center 
justify-center">
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:261: 
                                   <MessageCircle 
className="h-6 w-6 text-blue-600" />
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:266: 
                               <span 
className="text-emerald-600">{stats.response_sla.met} 
ملتزم</span>
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:267: 
                               <span 
className="text-red-600">{stats.response_sla.breached} 
متجاوز</span>
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:282: 
                               <div className="h-12 w-12 
rounded-full bg-green-100 dark:bg-green-950 flex 
items-center justify-center">
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:283: 
                                   <Timer className="h-6 w-6 
text-green-600" />
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:288: 
                               <span 
className="text-emerald-600">{stats.resolution_sla.met} 
ملتزم</span>
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:289: 
                               <span 
className="text-red-600">{stats.resolution_sla.breached} 
متجاوز</span>
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:301: 
                                       <MessageCircle 
className="h-3 w-3 text-blue-500" />
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:308: 
                                       <Timer className="h-3 
w-3 text-green-500" />
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:378: 
                                                           
<MessageCircle className="h-3 w-3 text-blue-500" />
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:392: 
                                                           
<Timer className="h-3 w-3 text-green-500" />
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:463: 
                                                           
<MessageCircle className="h-3 w-3 text-blue-500" />
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:473: 
                                                           
<Timer className="h-3 w-3 text-green-500" />
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:511: 
                                       <div className="p-3 
bg-emerald-50 dark:bg-emerald-950/20 rounded-lg">
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:512: 
                                           <div 
className="text-emerald-600 text-sm">موافق عليها</div>
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:515: 
                                       <div className="p-3 
bg-red-50 dark:bg-red-950/20 rounded-lg">
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:516: 
                                           <div 
className="text-red-600 text-sm">مرفوضة</div>
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:519: 
                                       <div className="p-3 
bg-amber-50 dark:bg-amber-950/20 rounded-lg">
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:520: 
                                           <div 
className="text-amber-600 text-sm">معلقة</div>
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:561: 
                                               
<MessageCircle className="h-4 w-4 text-blue-500" />
apps\admin\app\(manager)\manager-sla-analytics\page.tsx:565: 
                                               <Timer 
className="h-4 w-4 text-green-500" />
apps\admin\app\(manager)\manager-sla-settings\page.tsx:792:  
                              <AlertTriangle className="h-5 
w-5 text-amber-500" />
apps\admin\app\(manager)\manager-sla-settings\page.tsx:830:  
                                          <Badge 
variant="outline" className="bg-amber-50 text-amber-700 
border-amber-200">
apps\admin\app\(manager)\manager-sla-settings\page.tsx:844:  
                                              
className="h-full bg-amber-500 transition-all"
apps\admin\app\(manager)\manager-sla-settings\page.tsx:861:  
                                          <Badge 
variant="outline" className="bg-orange-50 text-orange-700 
border-orange-200">
apps\admin\app\(manager)\manager-sla-settings\page.tsx:875:  
                                              
className="h-full bg-orange-500 transition-all"
apps\admin\app\(manager)\manager-sla-settings\page.tsx:899:  
                              <Building2 className="h-5 w-5 
text-blue-500" />
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1100: 
                               <Timer className="h-5 w-5 
text-purple-500" />
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1135: 
                                               <div 
className="font-medium text-blue-600">
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1141: 
                                               <div 
className="font-medium text-green-600">
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1166: 
                               <Users className="h-5 w-5 
text-blue-500" />
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1499: 
                                   <div className="p-2 
rounded-full bg-amber-100">
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1500: 
                                       <AlertCircle 
className="h-5 w-5 text-amber-600" />
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1512: 
                                   <div className="p-2 
rounded-full bg-emerald-100">
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1513: 
                                       <CheckCircle2 
className="h-5 w-5 text-emerald-600" />
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1525: 
                                   <div className="p-2 
rounded-full bg-red-100">
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1526: 
                                       <XCircle 
className="h-5 w-5 text-red-600" />
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1543: 
                                       <Clock className="h-5 
w-5 text-amber-500" />
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1578: 
                                                   ? 
"cursor-pointer hover:bg-amber-50/50 border-amber-200 
bg-amber-50/30"
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1584: 
                                               
{request.status === 'pending' && <AlertCircle className="h-5 
w-5 text-amber-500" />}
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1585: 
                                               
{request.status === 'approved' && <CheckCircle2 
className="h-5 w-5 text-emerald-500" />}
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1586: 
                                               
{request.status === 'rejected' && <XCircle className="h-5 
w-5 text-red-500" />}
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1593: 
                                                   
{request.status === 'pending' && <Badge variant="outline" 
className="bg-amber-50 text-amber-700 border-amber-200">قيد 
الانتظار</Badge>}
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1594: 
                                                   
{request.status === 'approved' && <Badge variant="outline" 
className="bg-emerald-50 text-emerald-700 
border-emerald-200">موافق عليه</Badge>}
apps\admin\app\(manager)\manager-sla-settings\page.tsx:1595: 
                                                   
{request.status === 'rejected' && <Badge variant="outline" 
className="bg-red-50 text-red-700 
border-red-200">مرفوض</Badge>}
apps\admin\app\(manager)\manager-team\page.tsx:78:    busy: 
{ label: 'مشغول', color: 'bg-amber-500', icon: 
AlertTriangle, textColor: 'text-amber-600 
dark:text-amber-400' },
apps\admin\app\(manager)\manager-team\page.tsx:86:    
medium: { label: 'متوسط', color: 'bg-amber-500', range: [41, 
70] },
apps\admin\app\(manager)\manager-team\page.tsx:87:    high: 
{ label: 'مرتفع', color: 'bg-orange-500', range: [71, 90] },
apps\admin\app\(manager)\manager-team\page.tsx:266:          
      <Card className="bg-gradient-to-br from-amber-500/10 
to-transparent border-amber-500/20">
apps\admin\app\(manager)\manager-team\page.tsx:271:          
                      <p className="text-2xl font-bold 
text-amber-600 dark:text-amber-400">{stats.busy}</p>
apps\admin\app\(manager)\manager-team\page.tsx:273:          
                  <AlertTriangle className="h-8 w-8 
text-amber-500/50" />
apps\admin\app\(manager)\manager-team\page.tsx:534:          
                                              <p 
className="flex items-center justify-center gap-0.5 text-lg 
font-bold text-amber-600 dark:text-amber-400">
apps\admin\app\(manager)\manager-team\page.tsx:602:          
                                      <Award className="h-4 
w-4 text-amber-500" />
apps\admin\app\(manager)\manager-team\page.tsx:634:          
                                  <span className="flex 
items-center gap-1 font-bold text-amber-600 
dark:text-amber-400">
apps\admin\app\(manager)\manager-team-permissions\page.tsx:88
:                        <ShieldCheck className="h-8 w-8 
text-blue-500" />
apps\admin\app\(manager)\manager-team-permissions\page.tsx:17
3:            <Card className="border-blue-200 
dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20">
apps\admin\app\(manager)\manager-team-permissions\page.tsx:17
6:                        <Settings className="h-5 w-5 
text-blue-500 mt-0.5" />
apps\admin\app\(manager)\manager-team-permissions\page.tsx:17
8:                            <p className="font-medium 
text-blue-700 dark:text-blue-300">
apps\admin\app\(manager)\manager-team-permissions\page.tsx:18
1:                            <ul className="text-blue-600 
dark:text-blue-400 space-y-1 list-disc list-inside">
apps\admin\app\(manager)\manager-telegram-settings\page.tsx:2
40:                        <Send className="h-6 w-6 
text-blue-500" />
apps\admin\app\(manager)\manager-telegram-settings\page.tsx:6
57:                                                    
className="text-blue-600 hover:underline inline-flex 
items-center gap-1"
apps\admin\app\(manager)\manager-telegram-settings\page.tsx:6
78:                                    <CheckCircle 
className="h-6 w-6 text-green-500" />
apps\admin\app\(manager)\manager-tickets\page.tsx:96:    
in_progress: { label: 'قيد المعالجة', color: 
'bg-amber-500/10 text-amber-600 dark:text-amber-400', icon: 
Loader2 },
apps\admin\app\(manager)\manager-tickets\page.tsx:97:    
pending: { label: 'معلقة', color: 'bg-orange-500/10 
text-orange-600 dark:text-orange-400', icon: Clock },
apps\admin\app\(manager)\manager-tickets\page.tsx:120:    
pending: { label: 'معلقة', color: 'bg-amber-500', bgLight: 
'bg-amber-500/10' },
apps\admin\app\(manager)\manager-tickets\page.tsx:514:       
                 <Card className="bg-gradient-to-br 
from-amber-500/10 to-transparent border-amber-500/20">
apps\admin\app\(manager)\manager-tickets\page.tsx:519:       
                                 <p className="text-2xl 
font-bold text-amber-600 
dark:text-amber-400">{stats.inProgress}</p>
apps\admin\app\(manager)\manager-tickets\page.tsx:521:       
                             <Loader2 className="h-8 w-8 
text-amber-500/50" />
apps\admin\app\(manager)\manager-tickets\page.tsx:536:       
                 <Card className="bg-gradient-to-br 
from-orange-500/10 to-transparent border-orange-500/20">
apps\admin\app\(manager)\manager-tickets\page.tsx:541:       
                                 <p className="text-2xl 
font-bold text-orange-600 
dark:text-orange-400">{stats.unassigned}</p>
apps\admin\app\(manager)\manager-tickets\page.tsx:543:       
                             <UserPlus className="h-8 w-8 
text-orange-500/50" />
apps\admin\app\(manager)\manager-tiktok-settings\page.tsx:321
:                        <Music2 className="h-6 w-6 
text-pink-500" />
apps\admin\app\(manager)\manager-tiktok-settings\page.tsx:517
:                                    <CheckCircle 
className="h-4 w-4 text-green-600" />
apps\admin\app\(manager)\manager-tiktok-settings\page.tsx:822
:                                                    
className="text-blue-600 hover:underline inline-flex 
items-center gap-1"
apps\admin\app\(manager)\manager-tiktok-settings\page.tsx:843
:                                    <CheckCircle 
className="h-6 w-6 text-green-500" />
apps\admin\app\(manager)\manager-whatsapp-settings\page.tsx:2
99:                        <MessageSquare className="h-6 w-6 
text-green-600" />
apps\admin\app\(manager)\manager-whatsapp-settings\page.tsx:8
51:                                                <Wifi 
className="h-6 w-6 text-green-500" />
apps\admin\app\(manager)\manager-whatsapp-settings\page.tsx:8
93:                                        <CheckCircle 
className="h-4 w-4 text-green-500" />
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
236:            <FileText className="h-6 w-6 text-green-600" 
/>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
283:          <div className="flex items-center gap-2 p-3 
rounded-lg border border-amber-200 bg-amber-50/50 
dark:bg-amber-950/10">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
284:            <AlertCircle className="h-4 w-4 
text-amber-600 shrink-0" />
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
285:            <p className="text-xs text-amber-700">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
288:            <Button size="sm" variant="outline" 
className="shrink-0 h-7 text-xs border-amber-300" 
onClick={() => handleSync(true)}>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
299:        <StatCard label="معتمد" value={stats.approved} 
icon={CheckCircle} color="text-emerald-600" />
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
300:        <StatCard label="قيد المراجعة" 
value={stats.pending} icon={Clock} color="text-amber-600" />
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
301:        <StatCard label="تسويقي" value={stats.marketing} 
icon={Send} color="text-purple-600" />
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
302:        <StatCard label="خدمي" value={stats.utility} 
icon={Shield} color="text-sky-600" />
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
484:            <p className="text-[10px] text-blue-600">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
509:            className={cn("h-7 px-2", tpl.is_pinned && 
"text-amber-600")}
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
540:            <FileText className="h-5 w-5 text-green-600" 
/>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
653:                <UsageStat label="إرسال" 
value={usageStats.totals.sent} color="text-blue-600" />
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
654:                <UsageStat label="توصيل" 
value={usageStats.totals.delivered} color="text-emerald-600" 
suffix={`${usageStats.delivery_rate}%`} />
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
655:                <UsageStat label="قراءة" 
value={usageStats.totals.read} color="text-purple-600" 
suffix={`${usageStats.read_rate}%`} />
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
656:                <UsageStat label="فشل" 
value={usageStats.totals.failed} color="text-red-600" />
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
697:    <Card className="border-blue-200 bg-blue-50/30 
dark:bg-blue-950/10">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
699:        <div className="flex items-center gap-2 
text-blue-700 dark:text-blue-400">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
726:        <div className="rounded-lg border 
border-purple-200 bg-purple-50/30 dark:bg-purple-950/10 p-4">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
727:          <p className="text-sm font-bold 
text-purple-700 dark:text-purple-400 mb-1 flex items-center 
gap-1.5">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
731:          <p className="text-[10px] text-purple-600/70 
mb-4">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
738:            <div className="rounded-lg border-2 
border-purple-300 bg-background p-4 space-y-3">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
741:                  <span className="w-6 h-6 rounded-full 
bg-purple-600 text-white text-xs font-bold flex items-center 
justify-center">1</span>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
744:                <Badge className="text-[10px] 
bg-purple-100 text-purple-700">MARKETING — تسويقي</Badge>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
757:              <div className="rounded-lg border 
border-green-200 bg-green-50/30 p-3">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
758:                <p className="text-[10px] font-bold 
text-green-700 mb-1.5">📋 النص الأساسي (Body) — انسخه 
كاملاً:</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
770:              <div className="text-[10px] bg-blue-50 
dark:bg-blue-950/20 rounded p-2 border border-blue-200 
space-y-0.5">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
771:                <p className="font-bold 
text-blue-700">⚙️ ربط المتغيرات في معالج الرسائل 
الجماعية:</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
772:                <p className="text-blue-600">{"{{1}}"} ← 
اختر &quot;🧑 اسم العميل&quot; (يُعبأ تلقائياً لكل مستلم)</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
773:                <p className="text-blue-600">{"{{2}}"} ← 
اختر &quot;📝 نص الرسالة&quot; (النص الذي كتبته في 
الحملة)</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
774:                <p className="text-blue-600/70">يمكنك 
عكس الترتيب أو استخدام &quot;قيمة مخصصة&quot; لأي متغير حسب 
تصميمك</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
779:            <div className="rounded-lg border-2 
border-purple-300 bg-background p-4 space-y-3">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
782:                  <span className="w-6 h-6 rounded-full 
bg-purple-600 text-white text-xs font-bold flex items-center 
justify-center">2</span>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
785:                <Badge className="text-[10px] 
bg-purple-100 text-purple-700">MARKETING — تسويقي</Badge>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
798:              <div className="rounded-lg border 
border-green-200 bg-green-50/30 p-3">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
799:                <p className="text-[10px] font-bold 
text-green-700 mb-1.5">📋 النص الأساسي (Body) — انسخه 
كاملاً:</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
811:              <div className="text-[10px] bg-blue-50 
dark:bg-blue-950/20 rounded p-2 border border-blue-200 
space-y-0.5">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
812:                <p className="font-bold 
text-blue-700">⚙️ ربط المتغيرات في معالج الرسائل 
الجماعية:</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
813:                <p className="text-blue-600">{"{{1}}"} ← 
اختر &quot;🧑 اسم العميل&quot;</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
814:                <p className="text-blue-600">{"{{2}}"} ← 
اختر &quot;🛍️ تفاصيل المنتجات (من الكتالوج)&quot; — يُملأ 
تلقائياً بأسماء وأسعار ووصف المنتجات المختارة</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
819:            <div className="rounded-lg border-2 
border-purple-300 bg-background p-4 space-y-3">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
822:                  <span className="w-6 h-6 rounded-full 
bg-purple-600 text-white text-xs font-bold flex items-center 
justify-center">3</span>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
825:                <Badge className="text-[10px] 
bg-purple-100 text-purple-700">MARKETING — تسويقي</Badge>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
838:              <div className="rounded-lg border 
border-green-200 bg-green-50/30 p-3">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
839:                <p className="text-[10px] font-bold 
text-green-700 mb-1.5">📋 النص الأساسي (Body) — انسخه 
كاملاً:</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
851:              <div className="text-[10px] bg-blue-50 
dark:bg-blue-950/20 rounded p-2 border border-blue-200 
space-y-0.5">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
852:                <p className="font-bold 
text-blue-700">⚙️ ربط المتغيرات في معالج الرسائل 
الجماعية:</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
853:                <p className="text-blue-600">{"{{1}}"} ← 
اختر &quot;🧑 اسم العميل&quot;</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
854:                <p className="text-blue-600">{"{{2}}"} ← 
اختر &quot;📋 تفاصيل الخدمات (من الكتالوج)&quot; — يُملأ 
تلقائياً بأسماء ورسوم ومدة الخدمات المختارة</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
859:            <div className="rounded-lg border-2 
border-sky-300 bg-background p-4 space-y-3">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
862:                  <span className="w-6 h-6 rounded-full 
bg-sky-600 text-white text-xs font-bold flex items-center 
justify-center">4</span>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
865:                <Badge className="text-[10px] bg-sky-100 
text-sky-700">UTILITY — خدمي</Badge>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
879:              <div className="rounded-lg border 
border-green-200 bg-green-50/30 p-3">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
880:                <p className="text-[10px] font-bold 
text-green-700 mb-1.5">📋 النص الأساسي (Body) — انسخه 
كاملاً:</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
891:              <div className="text-[10px] bg-blue-50 
dark:bg-blue-950/20 rounded p-2 border border-blue-200 
space-y-0.5">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
892:                <p className="font-bold 
text-blue-700">⚙️ كيف يعمل:</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
893:                <p className="text-blue-600">{"{{1}}"} 
يُعبأ تلقائياً باسم العميل — لا حاجة لربط متغيرات يدوياً</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
894:                <p className="text-blue-600/70">هذا 
القالب يظهر تلقائياً عند تولي محادثة بنافذة منتهية في صفحة 
&quot;إدارة المحادثات&quot;</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1028:        <div className="rounded-lg border-2 
border-red-300 bg-red-50/50 dark:bg-red-950/10 p-4 
space-y-3">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1029:          <p className="text-sm font-bold text-red-700 
flex items-center gap-2">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1034:          <div className="text-xs text-red-700/90 
space-y-2">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1040:            <div className="bg-red-100/50 
dark:bg-red-900/20 rounded p-2.5 space-y-1.5">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1042:              <ul className="list-disc list-inside 
space-y-0.5 text-red-600/90">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1043:                <li>Meta API تُرجع <code 
className="bg-red-200/50 px-1 rounded">status=200</code> و 
<code className="bg-red-200/50 px-1 
rounded">message_status=accepted</code></li>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1050:            <div className="bg-green-100/50 
dark:bg-green-900/20 rounded p-2.5 space-y-1.5 border 
border-green-300">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1051:              <p className="font-semibold 
text-green-700">الحل: استخدم قوالب Utility (خدمية) للرسائل 
المهمة</p>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1052:              <ul className="list-disc list-inside 
space-y-0.5 text-green-600/90">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1056:                <li>قالب <code 
className="bg-green-200/50 px-1 
rounded">support_followup_v1</code> أعلاه هو مثال على قالب 
Utility</li>
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1060:            <p className="text-[10px] text-red-600/70">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1066:                className="underline hover:text-red-700"
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1074:        <div className="rounded-lg border 
border-amber-200 bg-amber-50/50 dark:bg-amber-950/10 p-3">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1075:          <p className="text-xs font-semibold 
text-amber-700 mb-2 flex items-center gap-1.5">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1079:          <ul className="text-[11px] text-amber-700/80 
space-y-1 list-disc list-inside">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1099:      <div className="shrink-0 w-7 h-7 rounded-full 
bg-blue-100 dark:bg-blue-900/40 text-blue-700 
dark:text-blue-300 flex items-center justify-center text-xs 
font-bold">
apps\admin\app\(manager)\manager-whatsapp-templates\page.tsx:
1107:            className="inline-flex items-center gap-1 
text-xs text-blue-600 hover:underline mt-1">
apps\admin\app\forgot-password\page.tsx:98:              
<div className="mx-auto flex items-center justify-center 
h-12 w-12 rounded-full bg-green-100 mb-4">
apps\admin\app\forgot-password\page.tsx:99:                
<svg className="h-6 w-6 text-green-600" fill="none" 
stroke="currentColor" viewBox="0 0 24 24">
apps\admin\app\forgot-password\page.tsx:135:          <Card 
className="border-blue-200 bg-blue-50 dark:bg-blue-900/20">
apps\admin\app\forgot-password\page.tsx:139:                 
 <svg className="h-5 w-5 text-blue-600" fill="currentColor" 
viewBox="0 0 20 20">
apps\admin\app\forgot-password\page.tsx:144:                 
 <h3 className="text-sm font-medium text-blue-800 
dark:text-blue-200">
apps\admin\app\forgot-password\page.tsx:147:                 
 <div className="mt-2 text-sm text-blue-700 
dark:text-blue-300">
apps\admin\app\forgot-password\page.tsx:264:        <Card 
className="border-amber-200 bg-amber-50 
dark:bg-amber-900/20">
apps\admin\app\forgot-password\page.tsx:268:                
<svg className="h-5 w-5 text-amber-600" fill="currentColor" 
viewBox="0 0 20 20">
apps\admin\app\forgot-password\page.tsx:273:                
<h3 className="text-sm font-medium text-amber-800 
dark:text-amber-200">
apps\admin\app\forgot-password\page.tsx:276:                
<div className="mt-1 text-sm text-amber-700 
dark:text-amber-300">
apps\admin\app\landing\[tenantSlug]\page.tsx:178:            
    <div className="w-16 h-16 rounded-full bg-red-50 flex 
items-center justify-center mx-auto mb-4">
apps\admin\app\landing\[tenantSlug]\page.tsx:198:            
    <div className="w-16 h-16 rounded-full bg-blue-50 flex 
items-center justify-center mx-auto mb-4">
apps\admin\app\landing\layout.tsx:51:.dark .text-blue-600 { 
color: rgb(37 99 235) !important; }
apps\admin\app\landing\layout.tsx:52:.dark .text-yellow-500 
{ color: rgb(234 179 8) !important; }
apps\admin\app\login\page-old.tsx:161:                <div 
className="bg-red-50 dark:bg-red-900/20 border 
border-red-200 dark:border-red-800 rounded-md p-4">
apps\admin\app\login\page-old.tsx:164:                      
<svg className="h-5 w-5 text-red-400" fill="currentColor" 
viewBox="0 0 20 20">
apps\admin\app\login\page-old.tsx:169:                      
<h3 className="text-sm font-medium text-red-800 
dark:text-red-200">
apps\admin\app\login\page-old.tsx:172:                      
<div className="mt-2 text-sm text-red-700 dark:text-red-300">
apps\admin\app\login\page-old.tsx:187:                <div 
className="bg-yellow-50 dark:bg-yellow-900/20 border 
border-yellow-200 dark:border-yellow-800 rounded-md p-3">
apps\admin\app\login\page-old.tsx:190:                      
<svg className="h-5 w-5 text-yellow-400" fill="currentColor" 
viewBox="0 0 20 20">
apps\admin\app\login\page-old.tsx:195:                      
<p className="text-sm font-medium text-yellow-800 
dark:text-yellow-200">
apps\admin\app\login\page.tsx:254:              <div 
className="flex items-start gap-3 rounded-xl border 
border-blue-500/50 bg-blue-500/10 p-4">
apps\admin\app\login\page.tsx:255:                
<AlertCircle className="h-5 w-5 text-blue-600 
dark:text-blue-400 flex-shrink-0 mt-0.5" />
apps\admin\app\login\page.tsx:258:                    <h3 
className="text-sm font-semibold text-blue-700 
dark:text-blue-300">
apps\admin\app\login\page.tsx:261:                    <p 
className="text-sm text-blue-600 dark:text-blue-400 mt-1">
apps\admin\app\login\page.tsx:279:              <div 
className="flex items-start gap-3 rounded-xl border 
border-yellow-500/50 bg-yellow-500/10 p-3">
apps\admin\app\login\page.tsx:280:                
<AlertCircle className="h-5 w-5 text-yellow-600 
dark:text-yellow-500 flex-shrink-0 mt-0.5" />
apps\admin\app\login\page.tsx:281:                <p 
className="text-sm font-medium text-yellow-800 
dark:text-yellow-200">
apps\admin\app\register\page.tsx:205:              <div 
className="mx-auto flex items-center justify-center h-12 
w-12 rounded-full bg-red-100 mb-4">
apps\admin\app\register\page.tsx:206:                <svg 
className="h-6 w-6 text-red-600" fill="none" 
stroke="currentColor" viewBox="0 0 24 24">
apps\admin\app\register\page.tsx:274:          <Card 
className="border-green-500/30 bg-green-500/10 shadow-lg 
shadow-green-500/10">
apps\admin\app\register\page.tsx:278:                  <div 
className="flex h-10 w-10 items-center justify-center 
rounded-full bg-green-500/20">
apps\admin\app\register\page.tsx:279:                    
<svg className="h-5 w-5 text-green-600 dark:text-green-400" 
fill="currentColor" viewBox="0 0 20 20">
apps\admin\app\register\page.tsx:285:                  <p 
className="text-sm font-semibold text-green-700 
dark:text-green-300">
apps\admin\app\register\page.tsx:289:                    <p 
className="text-xs text-green-600 dark:text-green-400 mt-1">
apps\admin\app\register\page.tsx:357:                    
<div className={`flex items-center gap-2 text-xs 
${password.length >= 8 ? 'text-green-600 
dark:text-green-400' : 'text-muted-foreground'}`}>
apps\admin\app\register\page.tsx:358:                      
<div className={`w-1.5 h-1.5 rounded-full ${password.length 
>= 8 ? 'bg-green-500' : 'bg-gray-300'}`} />
apps\admin\app\register\page.tsx:361:                    
<div className={`flex items-center gap-2 text-xs 
${/[A-Z]/.test(password) ? 'text-green-600 
dark:text-green-400' : 'text-muted-foreground'}`}>
apps\admin\app\register\page.tsx:362:                      
<div className={`w-1.5 h-1.5 rounded-full 
${/[A-Z]/.test(password) ? 'bg-green-500' : 'bg-gray-300'}`} 
/>
apps\admin\app\register\page.tsx:365:                    
<div className={`flex items-center gap-2 text-xs 
${/[a-z]/.test(password) ? 'text-green-600 
dark:text-green-400' : 'text-muted-foreground'}`}>
apps\admin\app\register\page.tsx:366:                      
<div className={`w-1.5 h-1.5 rounded-full 
${/[a-z]/.test(password) ? 'bg-green-500' : 'bg-gray-300'}`} 
/>
apps\admin\app\register\page.tsx:369:                    
<div className={`flex items-center gap-2 text-xs 
${/\d/.test(password) ? 'text-green-600 dark:text-green-400' 
: 'text-muted-foreground'}`}>
apps\admin\app\register\page.tsx:370:                      
<div className={`w-1.5 h-1.5 rounded-full 
${/\d/.test(password) ? 'bg-green-500' : 'bg-gray-300'}`} />
apps\admin\app\reset-password\page.tsx:180:              
<div className="mx-auto flex items-center justify-center 
h-12 w-12 rounded-full bg-green-100 mb-4">
apps\admin\app\reset-password\page.tsx:181:                
<svg className="h-6 w-6 text-green-600" fill="none" 
stroke="currentColor" viewBox="0 0 24 24">
apps\admin\app\reset-password\page.tsx:246:              
<div className="mx-auto flex items-center justify-center 
h-12 w-12 rounded-full bg-red-100 mb-4">
apps\admin\app\reset-password\page.tsx:247:                
<svg className="h-6 w-6 text-red-600" fill="none" 
stroke="currentColor" viewBox="0 0 24 24">
apps\admin\app\reset-password\page.tsx:347:                  
  <div className={`flex items-center space-x-2 
${password.length >= 8 ? 'text-green-600' : 
'text-gray-400'}`}>
apps\admin\app\reset-password\page.tsx:348:                  
    <div className={`w-2 h-2 rounded-full ${password.length 
>= 8 ? 'bg-green-500' : 'bg-gray-300'}`} />
apps\admin\app\reset-password\page.tsx:351:                  
  <div className={`flex items-center space-x-2 
${/[A-Z]/.test(password) ? 'text-green-600' : 
'text-gray-400'}`}>
apps\admin\app\reset-password\page.tsx:352:                  
    <div className={`w-2 h-2 rounded-full 
${/[A-Z]/.test(password) ? 'bg-green-500' : 'bg-gray-300'}`} 
/>
apps\admin\app\reset-password\page.tsx:355:                  
  <div className={`flex items-center space-x-2 
${/[a-z]/.test(password) ? 'text-green-600' : 
'text-gray-400'}`}>
apps\admin\app\reset-password\page.tsx:356:                  
    <div className={`w-2 h-2 rounded-full 
${/[a-z]/.test(password) ? 'bg-green-500' : 'bg-gray-300'}`} 
/>
apps\admin\app\reset-password\page.tsx:359:                  
  <div className={`flex items-center space-x-2 
${/\d/.test(password) ? 'text-green-600' : 
'text-gray-400'}`}>
apps\admin\app\reset-password\page.tsx:360:                  
    <div className={`w-2 h-2 rounded-full 
${/\d/.test(password) ? 'bg-green-500' : 'bg-gray-300'}`} />
apps\admin\app\verify-email\page.tsx:220:              <div 
className="mx-auto flex items-center justify-center h-12 
w-12 rounded-full bg-green-100 mb-4">
apps\admin\app\verify-email\page.tsx:221:                
<svg className="h-6 w-6 text-green-600" fill="none" 
stroke="currentColor" viewBox="0 0 24 24">
apps\admin\app\verify-email\page.tsx:288:            <div 
className="mx-auto flex items-center justify-center h-12 
w-12 rounded-full bg-red-100 mb-4">
apps\admin\app\verify-email\page.tsx:289:              <svg 
className="h-6 w-6 text-red-600" fill="none" 
stroke="currentColor" viewBox="0 0 24 24">
apps\admin\components\admin\invite-user-modal.tsx:210:       
                   <p className="mt-1 text-xs 
text-amber-600">
apps\admin\components\admin\invite-user-modal.tsx:255:       
           <div className="mx-auto flex items-center 
justify-center h-12 w-12 rounded-full bg-green-100 mb-4">
apps\admin\components\admin\invite-user-modal.tsx:256:       
             <svg className="h-6 w-6 text-green-600" 
fill="none" stroke="currentColor" viewBox="0 0 24 24">
apps\admin\components\admin\invite-user-modal.tsx:312:       
               <div className="bg-blue-50 
dark:bg-blue-900/20 border border-blue-200 
dark:border-blue-800 rounded-lg p-3">
apps\admin\components\admin\invite-user-modal.tsx:315:       
                     <svg className="h-5 w-5 text-blue-600" 
fill="currentColor" viewBox="0 0 20 20">
apps\admin\components\admin\invite-user-modal.tsx:320:       
                     <p className="text-sm text-blue-800 
dark:text-blue-200">
apps\admin\components\admin\user-management-dashboard.tsx:45:
    { value: 'system_admin', label: 'مدير النظام', color: 
'bg-red-100 text-red-800 dark:bg-red-900/30 
dark:text-red-300' },
apps\admin\components\admin\user-management-dashboard.tsx:46:
    { value: 'support_manager', label: 'مدير الدعم', color: 
'bg-blue-100 text-blue-800 dark:bg-blue-900/30 
dark:text-blue-300' },
apps\admin\components\admin\user-management-dashboard.tsx:47:
    { value: 'support_agent', label: 'وكيل الدعم', color: 
'bg-green-100 text-green-800 dark:bg-green-900/30 
dark:text-green-300' },
apps\admin\components\admin\user-management-dashboard.tsx:52:
    { value: 'active', label: 'نشط', icon: CheckCircle, 
color: 'text-green-500 dark:text-green-400' },
apps\admin\components\admin\user-management-dashboard.tsx:53:
    { value: 'inactive', label: 'غير نشط', icon: XCircle, 
color: 'text-red-500 dark:text-red-400' }
apps\admin\components\admin\user-management-dashboard.tsx:128
:    if (activeTickets <= 5) return { label: 'منخفض', color: 
'bg-green-100 text-green-800 dark:bg-green-900/30 
dark:text-green-300' }
apps\admin\components\admin\user-management-dashboard.tsx:129
:    if (activeTickets <= 10) return { label: 'طبيعي', 
color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 
dark:text-blue-300' }
apps\admin\components\admin\user-management-dashboard.tsx:130
:    if (activeTickets <= 15) return { label: 'مرتفع', 
color: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 
dark:text-yellow-300' }
apps\admin\components\admin\user-management-dashboard.tsx:131
:    return { label: 'مفرط', color: 'bg-red-100 text-red-800 
dark:bg-red-900/30 dark:text-red-300' }
apps\admin\components\admin\user-management-dashboard.tsx:145
:              <Users className="h-8 w-8 text-blue-600 
dark:text-blue-400" />
apps\admin\components\admin\user-management-dashboard.tsx:155
:              <Activity className="h-8 w-8 text-green-600 
dark:text-green-400" />
apps\admin\components\admin\user-management-dashboard.tsx:165
:              <XCircle className="h-8 w-8 text-red-600 
dark:text-red-400" />
apps\admin\components\admin\user-management-dashboard.tsx:175
:              <Ticket className="h-8 w-8 text-purple-600 
dark:text-purple-400" />
apps\admin\components\admin\user-management-dashboard.tsx:194
:                className="inline-flex items-center px-4 
py-2 border border-transparent text-sm font-medium 
rounded-md text-white bg-blue-600 hover:bg-blue-700 
dark:bg-blue-700 dark:hover:bg-blue-600"
apps\admin\components\admin\user-management-dashboard.tsx:209
:                className="w-full bg-background border 
border-border rounded-md px-3 py-2 text-foreground 
focus:ring-2 focus:ring-blue-500 focus:outline-none 
appearance-none"
apps\admin\components\admin\user-management-dashboard.tsx:226
:                className="pr-10 w-full bg-background 
border border-border rounded-md px-3 py-2 text-foreground 
placeholder:text-muted-foreground focus:ring-2 
focus:ring-blue-500 focus:outline-none"
apps\admin\components\admin\user-management-dashboard.tsx:234
:                className="w-full bg-background border 
border-border rounded-md px-3 py-2 text-foreground 
focus:ring-2 focus:ring-blue-500 focus:outline-none 
appearance-none"
apps\admin\components\admin\user-management-dashboard.tsx:248
:                className="w-full bg-background border 
border-border rounded-md px-3 py-2 text-foreground 
focus:ring-2 focus:ring-blue-500 focus:outline-none 
appearance-none"
apps\admin\components\admin\user-management-dashboard.tsx:334
:                          className="text-blue-600 
hover:text-blue-800 dark:text-blue-400 
dark:hover:text-blue-300 ml-3"
apps\admin\components\admin\user-management-dashboard.tsx:356
:                                <TrendingUp className="h-4 
w-4 ml-2 text-blue-500" />
apps\admin\components\admin\user-management-dashboard.tsx:386
:                                <Users className="h-4 w-4 
ml-2 text-green-500" />
apps\admin\components\admin\user-management-dashboard.tsx:415
:                                <Calendar className="h-4 
w-4 ml-2 text-purple-500" />
apps\admin\components\admin\user-management-dashboard.tsx:449
:                              <Bell className="h-4 w-4 ml-2 
text-orange-500" />
apps\admin\components\agent\my-transfer-requests-panel.tsx:30
:    pending: { label: 'قيد الانتظار', color: 'bg-yellow-100 
text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300', 
icon: Clock },
apps\admin\components\agent\my-transfer-requests-panel.tsx:31
:    approved: { label: 'مقبول', color: 'bg-green-100 
text-green-700 dark:bg-green-900/30 dark:text-green-300', 
icon: Check },
apps\admin\components\agent\my-transfer-requests-panel.tsx:32
:    rejected: { label: 'مرفوض', color: 'bg-red-100 
text-red-700 dark:bg-red-900/30 dark:text-red-300', icon: X 
},
apps\admin\components\agent\pending-transfers-panel.tsx:145: 
           <Card className="border-orange-200 bg-orange-50 
dark:border-orange-800 dark:bg-orange-950/30">
apps\admin\components\agent\pending-transfers-panel.tsx:149: 
                           <ArrowLeftRight className="h-5 
w-5 text-orange-600" />
apps\admin\components\agent\pending-transfers-panel.tsx:151: 
                           <Badge variant="secondary" 
className="bg-orange-200 text-orange-700">
apps\admin\components\agent\pending-transfers-panel.tsx:192: 
                                   className="bg-green-600 
hover:bg-green-700"
apps\admin\components\auth\admin-protected-page.tsx:125:     
     <div className="p-4 bg-amber-100 dark:bg-amber-900/30 
rounded-full">
apps\admin\components\auth\admin-protected-page.tsx:126:     
       <Shield className="h-12 w-12 text-amber-600 
dark:text-amber-400" />
apps\admin\components\auth\invitation-registration-form.tsx:1
59:          <div className="mx-auto h-12 w-12 flex 
items-center justify-center rounded-full bg-blue-100">
apps\admin\components\auth\invitation-registration-form.tsx:1
60:            <CheckCircle className="h-6 w-6 
text-blue-600" />
apps\admin\components\auth\invitation-registration-form.tsx:1
79:              <div className="flex items-center space-x-2 
text-green-600">
apps\admin\components\auth\invitation-registration-form.tsx:1
89:              <div className="flex items-center space-x-2 
text-red-600">
apps\admin\components\auth\invitation-registration-form.tsx:2
08:                className="relative block w-full px-3 
py-2 border border-gray-300 placeholder-gray-500 
text-gray-900 rounded-md focus:outline-none 
focus:ring-blue-500 focus:border-blue-500 focus:z-10 
sm:text-sm"
apps\admin\components\auth\invitation-registration-form.tsx:2
11:                <p className="mt-1 text-sm 
text-red-600">{errors.invitationCode.message}</p>
apps\admin\components\auth\invitation-registration-form.tsx:2
25:                className="relative block w-full px-3 
py-2 border border-gray-300 placeholder-gray-500 
text-gray-900 rounded-md focus:outline-none 
focus:ring-blue-500 focus:border-blue-500 focus:z-10 
sm:text-sm"
apps\admin\components\auth\invitation-registration-form.tsx:2
28:                <p className="mt-1 text-sm 
text-red-600">{errors.email.message}</p>
apps\admin\components\auth\invitation-registration-form.tsx:2
42:                className="relative block w-full px-3 
py-2 border border-gray-300 placeholder-gray-500 
text-gray-900 rounded-md focus:outline-none 
focus:ring-blue-500 focus:border-blue-500 focus:z-10 
sm:text-sm"
apps\admin\components\auth\invitation-registration-form.tsx:2
45:                <p className="mt-1 text-sm 
text-red-600">{errors.name.message}</p>
apps\admin\components\auth\invitation-registration-form.tsx:2
59:                className="relative block w-full px-3 
py-2 pr-10 border border-gray-300 placeholder-gray-500 
text-gray-900 rounded-md focus:outline-none 
focus:ring-blue-500 focus:border-blue-500 focus:z-10 
sm:text-sm"
apps\admin\components\auth\invitation-registration-form.tsx:2
73:                <p className="mt-1 text-sm 
text-red-600">{errors.password.message}</p>
apps\admin\components\auth\invitation-registration-form.tsx:2
87:                className="relative block w-full px-3 
py-2 pr-10 border border-gray-300 placeholder-gray-500 
text-gray-900 rounded-md focus:outline-none 
focus:ring-blue-500 focus:border-blue-500 focus:z-10 
sm:text-sm"
apps\admin\components\auth\invitation-registration-form.tsx:3
01:                <p className="mt-1 text-sm 
text-red-600">{errors.confirmPassword.message}</p>
apps\admin\components\auth\invitation-registration-form.tsx:3
10:              className="group relative w-full flex 
justify-center py-2 px-4 border border-transparent text-sm 
font-medium rounded-md text-white bg-blue-600 
hover:bg-blue-700 focus:outline-none focus:ring-2 
focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 
disabled:cursor-not-allowed"
apps\admin\components\auth\protected-route.tsx:100:          
<div className="h-16 w-16 mx-auto mb-4 flex items-center 
justify-center rounded-full bg-red-100 text-red-600">
apps\admin\components\auth\protected-route.tsx:133:          
  <div className="h-16 w-16 mx-auto mb-4 flex items-center 
justify-center rounded-full bg-yellow-100 text-yellow-600">
apps\admin\components\auth\user-menu.tsx:181:            
className="flex items-center px-3 py-2 text-sm 
cursor-pointer hover:bg-red-50 dark:hover:bg-red-900/10 
text-red-600 dark:text-red-400 rounded-md"
apps\admin\components\chat\agent-kb-search.tsx:171:          
        <Check className="mr-1 h-3 w-3 text-green-500" />
apps\admin\components\chat\chat-message.tsx:143:             
                   <Check className="h-3 w-3 text-green-500" 
/>
apps\admin\components\chat\chat-message.tsx:271:             
         <ThumbsUp className="h-3 w-3 text-green-500" />
apps\admin\components\chat\chat-message.tsx:276:             
         <ThumbsDown className="h-3 w-3 text-red-500" />
apps\admin\components\chat\chat-message.tsx:286:             
       className="h-6 w-6 hover:text-green-500"
apps\admin\components\chat\chat-message.tsx:295:             
       className="h-6 w-6 hover:text-red-500"
apps\admin\components\chat\chat-message.tsx:316:             
   <Check className="h-3 w-3 text-green-500" />
apps\admin\components\chat\chat-message.tsx:334:             
     <Check className="h-2.5 w-2.5 text-green-500" />
apps\admin\components\chat\rich-card.tsx:84:                 
                       badge === "مميز" && "bg-amber-500",
apps\admin\components\chat\rich-card.tsx:85:                 
                       badge.includes("خصم") && "bg-red-500",
apps\admin\components\chat\ticket-preview-card.tsx:198:    
suggestion.confidence >= 0.8 ? "text-green-600" :
apps\admin\components\chat\ticket-preview-card.tsx:199:    
suggestion.confidence >= 0.5 ? "text-yellow-600" : 
"text-orange-600"
apps\admin\components\contacts\ContactTierBadge.tsx:30:    
className: 'text-blue-700 border-blue-300',
apps\admin\components\customer\product-card.tsx:94:          
              <Star className="h-4 w-4 text-amber-500 
fill-amber-500 flex-shrink-0" />
apps\admin\components\customer\product-card.tsx:122:         
                   <Badge className="absolute top-1 right-1 
bg-red-500 text-xs">
apps\admin\components\customer\product-card.tsx:136:         
                       <Star className="h-4 w-4 
text-amber-500 fill-amber-500" />
apps\admin\components\customer\product-card.tsx:187:         
                                       isFavorite && 
"fill-red-500 text-red-500"
apps\admin\components\customer\product-card.tsx:231:         
               <Badge className="bg-amber-500">
apps\admin\components\customer\product-card.tsx:237:         
               <Badge className="bg-red-500">
apps\admin\components\customer\product-card.tsx:256:         
                       isFavorite && "fill-red-500 
text-red-500"
apps\admin\components\customer\product-detail.tsx:144:       
                     <Badge className="bg-amber-500">
apps\admin\components\customer\product-detail.tsx:150:       
                     <Badge className="bg-red-500">
apps\admin\components\customer\product-detail.tsx:172:       
                             isFavorite && "fill-red-500 
text-red-500"
apps\admin\components\customer\product-detail.tsx:275:       
                             <Check className="h-4 w-4 
text-green-500" />
apps\admin\components\customer\product-detail.tsx:276:       
                             <span 
className="text-green-600">
apps\admin\components\customer\product-detail.tsx:282:       
                             <X className="h-4 w-4 
text-red-500" />
apps\admin\components\customer\product-detail.tsx:283:       
                             <span 
className="text-red-600">غير متوفر</span>
apps\admin\components\customer\service-card.tsx:70:          
              <Star className="h-4 w-4 text-amber-500 
fill-amber-500 flex-shrink-0" />
apps\admin\components\customer\service-card.tsx:103:         
                       <Star className="h-4 w-4 
text-amber-500 fill-amber-500" />
apps\admin\components\customer\service-card.tsx:143:         
                                       isFavorite && 
"fill-red-500 text-red-500"
apps\admin\components\customer\service-card.tsx:178:         
           <Badge className="absolute top-2 right-2 
bg-amber-500">
apps\admin\components\customer\service-card.tsx:196:         
                       isFavorite && "fill-red-500 
text-red-500"
apps\admin\components\customer\service-detail.tsx:116:       
                     <Badge className="bg-amber-500">
apps\admin\components\customer\service-detail.tsx:137:       
                             isFavorite && "fill-red-500 
text-red-500"
apps\admin\components\customer\service-detail.tsx:266:       
                             <CheckCircle2 className="h-5 
w-5 text-green-500 mt-0.5 flex-shrink-0" />
apps\admin\components\customer\ticket-card.tsx:81:           
         ? 'border-r-blue-500 bg-blue-500/5 
dark:bg-blue-500/10'
apps\admin\components\dashboard\agent-leaderboard.tsx:61:    
                <Trophy className="h-4 w-4 text-amber-500" />
apps\admin\components\dashboard\agent-leaderboard.tsx:81:    
                                index === 0 ? 
"bg-amber-500/10 border border-amber-200/50 
dark:border-amber-800/50" :
apps\admin\components\dashboard\agent-leaderboard.tsx:99:    
                                    index === 0 ? 
"bg-amber-100 text-amber-700 dark:bg-amber-900 
dark:text-amber-300" : ""
apps\admin\components\dashboard\agent-leaderboard.tsx:131:   
                                     index === 0 ? 
"text-amber-600 dark:text-amber-400" : "text-foreground"
apps\admin\components\dashboard\evaluation-metrics.tsx:61:   
                     <div className="flex items-center 
gap-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 
px-2.5 py-1 rounded-full text-xs font-normal border 
border-amber-500/20">
apps\admin\components\dashboard\evaluation-metrics.tsx:88:   
                                         ? "fill-yellow-400 
text-yellow-400"
apps\admin\components\dashboard\evaluation-metrics.tsx:106:  
                              <CheckCircle2 className="h-3.5 
w-3.5 text-emerald-500" />
apps\admin\components\dashboard\evaluation-metrics.tsx:111:  
                      <Progress 
value={metrics.acceptance_rate} className="h-1.5 
bg-emerald-100 dark:bg-emerald-950/30">
apps\admin\components\dashboard\evaluation-metrics.tsx:113:  
                              className="h-full 
bg-emerald-500 transition-all"
apps\admin\components\dashboard\evaluation-metrics.tsx:123:  
                              <XCircle className="h-3.5 
w-3.5 text-rose-500" />
apps\admin\components\dashboard\evaluation-metrics.tsx:129:  
                      <Progress 
value={(metrics.rejected_count / (metrics.total_evaluations 
|| 1)) * 100} className="h-1.5 bg-rose-100 
dark:bg-rose-950/30">
apps\admin\components\dashboard\evaluation-metrics.tsx:131:  
                              className="h-full bg-rose-500 
transition-all"
apps\admin\components\dashboard\managed-teams-card.tsx:22:   
         <Card className={cn("border-amber-200/50 
bg-gradient-to-br from-amber-500/5 to-transparent", 
className)}>
apps\admin\components\dashboard\managed-teams-card.tsx:24:   
                 <div className="flex items-center gap-3 
text-amber-600 dark:text-amber-400">
apps\admin\components\dashboard\metric-card.tsx:43:          
                      className={`flex items-center text-xs 
mt-1 ${trend.isPositive ? "text-green-600 
dark:text-green-500" : "text-red-600 dark:text-red-500"
apps\admin\components\dashboard\quick-stats-grid.tsx:49:     
   default: 'from-blue-500/10 to-transparent 
border-blue-200/50 dark:border-blue-800/50',
apps\admin\components\dashboard\quick-stats-grid.tsx:50:     
   warning: 'from-amber-500/10 to-transparent 
border-amber-200/50 dark:border-amber-800/50',
apps\admin\components\dashboard\quick-stats-grid.tsx:51:     
   danger: 'from-red-500/10 to-transparent border-red-200/50 
dark:border-red-800/50',
apps\admin\components\dashboard\quick-stats-grid.tsx:52:     
   success: 'from-emerald-500/10 to-transparent 
border-emerald-200/50 dark:border-emerald-800/50'
apps\admin\components\dashboard\quick-stats-grid.tsx:56:     
   default: 'text-blue-500/70',
apps\admin\components\dashboard\quick-stats-grid.tsx:57:     
   warning: 'text-amber-500/70',
apps\admin\components\dashboard\quick-stats-grid.tsx:58:     
   danger: 'text-red-500/70',
apps\admin\components\dashboard\quick-stats-grid.tsx:59:     
   success: 'text-emerald-500/70'
apps\admin\components\dashboard\quick-stats-grid.tsx:63:     
   default: 'text-blue-600 dark:text-blue-400',
apps\admin\components\dashboard\quick-stats-grid.tsx:64:     
   warning: 'text-amber-600 dark:text-amber-400',
apps\admin\components\dashboard\quick-stats-grid.tsx:65:     
   danger: 'text-red-600 dark:text-red-400',
apps\admin\components\dashboard\quick-stats-grid.tsx:66:     
   success: 'text-emerald-600 dark:text-emerald-400'
apps\admin\components\dashboard\quick-stats-grid.tsx:86:     
                           change > 0 ? "text-emerald-600" : 
change < 0 ? "text-red-600" : "text-muted-foreground"
apps\admin\components\dashboard\recent-activity-table.tsx:20:
    user_created: { icon: UserPlus, color: "text-blue-500" },
apps\admin\components\dashboard\recent-activity-table.tsx:21:
    ticket_created: { icon: TicketIcon, color: 
"text-orange-500" },
apps\admin\components\dashboard\recent-activity-table.tsx:22:
    tenant_activated: { icon: Building2, color: 
"text-green-500" },
apps\admin\components\dashboard\recent-activity-table.tsx:23:
    user_login: { icon: LogIn, color: "text-purple-500" },
apps\admin\components\dashboard\sla-alerts-widget.tsx:29:    
        breached > 0 ? "border-red-200/50 
dark:border-red-900/50 bg-gradient-to-br from-red-500/5 
to-transparent" :
apps\admin\components\dashboard\sla-alerts-widget.tsx:30:    
            atRisk > 0 ? "border-amber-200/50 
dark:border-amber-900/50 bg-gradient-to-br from-amber-500/5 
to-transparent" :
apps\admin\components\dashboard\sla-alerts-widget.tsx:31:    
                "border-emerald-200/50 
dark:border-emerald-900/50 bg-gradient-to-br 
from-emerald-500/5 to-transparent",
apps\admin\components\dashboard\sla-alerts-widget.tsx:38:    
                    breached > 0 ? "text-red-500" :
apps\admin\components\dashboard\sla-alerts-widget.tsx:39:    
                        atRisk > 0 ? "text-amber-500" :
apps\admin\components\dashboard\sla-alerts-widget.tsx:40:    
                            "text-emerald-500"
apps\admin\components\dashboard\sla-alerts-widget.tsx:48:    
                    <div className="inline-flex items-center 
justify-center w-12 h-12 rounded-full bg-emerald-100 
dark:bg-emerald-900/30 mb-2">
apps\admin\components\dashboard\sla-alerts-widget.tsx:49:    
                        <ShieldAlert className="h-6 w-6 
text-emerald-600 dark:text-emerald-400" />
apps\admin\components\dashboard\sla-alerts-widget.tsx:51:    
                    <p className="text-sm font-medium 
text-emerald-600 dark:text-emerald-400">
apps\admin\components\dashboard\sla-alerts-widget.tsx:60:    
                        breached > 0 ? "bg-red-100/50 
dark:bg-red-900/20" : "bg-muted/30"
apps\admin\components\dashboard\sla-alerts-widget.tsx:65:    
                                breached > 0 ? 
"bg-red-200/50 dark:bg-red-800/30" : "bg-muted"
apps\admin\components\dashboard\sla-alerts-widget.tsx:69:    
                                    breached > 0 ? 
"text-red-600 dark:text-red-400" : "text-muted-foreground"
apps\admin\components\dashboard\sla-alerts-widget.tsx:88:    
                        atRisk > 0 ? "bg-amber-100/50 
dark:bg-amber-900/20" : "bg-muted/30"
apps\admin\components\dashboard\sla-alerts-widget.tsx:93:    
                                atRisk > 0 ? 
"bg-amber-200/50 dark:bg-amber-800/30" : "bg-muted"
apps\admin\components\dashboard\sla-alerts-widget.tsx:97:    
                                    atRisk > 0 ? 
"text-amber-600 dark:text-amber-400" : 
"text-muted-foreground"
apps\admin\components\dashboard\sla-alerts-widget.tsx:109:   
                                 atRisk > 0 ? 
"border-amber-500 text-amber-600 dark:text-amber-400" : ""
apps\admin\components\dashboard\sla-compliance-card.tsx:47:  
      blue: 'stroke-blue-500',
apps\admin\components\dashboard\sla-compliance-card.tsx:48:  
      emerald: 'stroke-emerald-500',
apps\admin\components\dashboard\sla-compliance-card.tsx:49:  
      amber: 'stroke-amber-500',
apps\admin\components\dashboard\sla-compliance-card.tsx:50:  
      rose: 'stroke-rose-500'
apps\admin\components\dashboard\sla-compliance-card.tsx:112: 
           variant === 'success' ? 'bg-emerald-50 
dark:bg-emerald-900/20' : 'bg-rose-50 dark:bg-rose-900/20'
apps\admin\components\dashboard\sla-compliance-card.tsx:115: 
               variant === 'success' ? 'text-emerald-600' : 
'text-rose-600'
apps\admin\components\dashboard\sla-compliance-card.tsx:123: 
                   variant === 'success' ? 'text-emerald-700 
dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
apps\admin\components\dashboard\sla-compliance-card.tsx:168: 
                   ? 'border-emerald-200/50 
bg-gradient-to-br from-emerald-500/5 to-transparent'
apps\admin\components\dashboard\sla-compliance-card.tsx:170: 
                   ? 'border-amber-200/50 bg-gradient-to-br 
from-amber-500/5 to-transparent'
apps\admin\components\dashboard\sla-compliance-card.tsx:171: 
                   : 'border-rose-200/50 bg-gradient-to-br 
from-rose-500/5 to-transparent'
apps\admin\components\dashboard\sla-compliance-card.tsx:178: 
                               ? 'bg-emerald-100 
dark:bg-emerald-900/30'
apps\admin\components\dashboard\sla-compliance-card.tsx:180: 
                               ? 'bg-amber-100 
dark:bg-amber-900/30'
apps\admin\components\dashboard\sla-compliance-card.tsx:181: 
                               : 'bg-rose-100 
dark:bg-rose-900/30'
apps\admin\components\dashboard\sla-compliance-card.tsx:186: 
                                   ? 'text-emerald-600'
apps\admin\components\dashboard\sla-compliance-card.tsx:188: 
                                   ? 'text-amber-600'
apps\admin\components\dashboard\sla-compliance-card.tsx:189: 
                                   : 'text-rose-600'
apps\admin\components\dashboard\team-performance-table.tsx:37
:    online: { label: 'متصل', color: 'bg-emerald-500' },
apps\admin\components\dashboard\team-performance-table.tsx:38
:    busy: { label: 'مشغول', color: 'bg-amber-500' },
apps\admin\components\dashboard\tickets-by-district.tsx:132: 
                                       <span 
className="text-amber-600 dark:text-amber-400 flex 
items-center gap-0.5">
apps\admin\components\dashboard\tickets-by-district.tsx:146: 
                                       className="absolute 
inset-y-0 right-0 bg-amber-500 transition-all"
apps\admin\components\instagram\instagram-config-dialog.tsx:1
63:                        <Instagram className="h-5 w-5 
text-pink-600" />
apps\admin\components\instagram\instagram-config-dialog.tsx:1
99:                                        <Badge 
variant="default" className="bg-gradient-to-r 
from-purple-500 to-pink-500">
apps\admin\components\instagram\instagram-config-dialog.tsx:4
56:                                                
className="text-pink-600 hover:underline inline-flex 
items-center gap-1"
apps\admin\components\instagram\instagram-config-dialog.tsx:4
92:                            <div className="flex 
items-center gap-3 p-4 border rounded-lg bg-gradient-to-r 
from-purple-50 to-pink-50 dark:from-purple-950/20 
dark:to-pink-950/20">
apps\admin\components\instagram\instagram-config-dialog.tsx:4
93:                                <CheckCircle 
className="h-5 w-5 text-pink-500" />
apps\admin\components\instagram\instagram-config-dialog.tsx:4
95:                                    <p 
className="font-medium text-pink-900 
dark:text-pink-100">الحساب مربوط</p>
apps\admin\components\instagram\instagram-config-dialog.tsx:4
96:                                    <p className="text-sm 
text-pink-700 dark:text-pink-300" dir="ltr">
apps\admin\components\instagram\instagram-config-dialog.tsx:5
00:                                        <p 
className="text-sm text-pink-700 dark:text-pink-300" 
dir="ltr">
apps\admin\components\instagram\instagram-config-dialog.tsx:5
05:                                        <p 
className="text-sm text-pink-700 dark:text-pink-300">
apps\admin\components\instagram\instagram-conversation-panel.
tsx:217:                return <CheckCheck className="h-3 
w-3 text-pink-500" />
apps\admin\components\instagram\instagram-conversation-panel.
tsx:230:                <Badge variant="outline" 
className="text-xs bg-gradient-to-r from-purple-100 
to-pink-100 dark:from-purple-900/20 dark:to-pink-900/20">
apps\admin\components\instagram\instagram-conversation-panel.
tsx:265:                        <Instagram className="h-4 
w-4 text-pink-600" />
apps\admin\components\instagram\instagram-conversation-panel.
tsx:284:                                    <Avatar 
className="ring-2 ring-gradient-to-r from-purple-500 
to-pink-500 ring-offset-2">
apps\admin\components\instagram\instagram-conversation-panel.
tsx:286:                                        
<AvatarFallback className="bg-gradient-to-br from-purple-400 
to-pink-400 text-white">
apps\admin\components\instagram\instagram-conversation-panel.
tsx:296:                                                
<span className="text-pink-600" dir="ltr">
apps\admin\components\instagram\instagram-conversation-panel.
tsx:329:                                <Avatar 
className="ring-2 ring-pink-500 ring-offset-2">
apps\admin\components\instagram\instagram-conversation-panel.
tsx:331:                                    <AvatarFallback 
className="bg-gradient-to-br from-purple-400 to-pink-400 
text-white">
apps\admin\components\instagram\instagram-conversation-panel.
tsx:339:                                            <span 
className="text-pink-600" dir="ltr">
apps\admin\components\instagram\instagram-conversation-panel.
tsx:400:                                                     
       ? "bg-gradient-to-r from-purple-600 to-pink-600 
text-white"
apps\admin\components\instagram\instagram-conversation-panel.
tsx:445:                                    
className="bg-gradient-to-r from-purple-600 to-pink-600 
hover:from-purple-700 hover:to-pink-700"
apps\admin\components\instagram\instagram-conversation-panel.
tsx:458:                        <Instagram className="h-16 
w-16 mb-4 text-pink-200" />
apps\admin\components\landing\sections\ContactSection.tsx:114
:                    الاسم <span 
className="text-red-500">*</span>
apps\admin\components\landing\sections\ContactSection.tsx:123
:                        errors.name ? 'border-red-300 
focus:ring-red-200' : 'border-gray-200 focus:ring-blue-200'
apps\admin\components\landing\sections\ContactSection.tsx:128
:                {errors.name && <p className="mt-1 text-sm 
text-red-500">{errors.name}</p>}
apps\admin\components\landing\sections\ContactSection.tsx:134
:                    البريد الإلكتروني <span 
className="text-red-500">*</span>
apps\admin\components\landing\sections\ContactSection.tsx:143
:                        errors.email ? 'border-red-300 
focus:ring-red-200' : 'border-gray-200 focus:ring-blue-200'
apps\admin\components\landing\sections\ContactSection.tsx:149
:                {errors.email && <p className="mt-1 text-sm 
text-red-500">{errors.email}</p>}
apps\admin\components\landing\sections\ContactSection.tsx:163
:                    className="w-full px-4 py-3 rounded-xl 
border bg-white transition-colors focus:outline-none 
focus:ring-2 border-gray-200 focus:ring-blue-200"
apps\admin\components\landing\sections\ContactSection.tsx:173
:                    الرسالة <span 
className="text-red-500">*</span>
apps\admin\components\landing\sections\ContactSection.tsx:182
:                        errors.message ? 'border-red-300 
focus:ring-red-200' : 'border-gray-200 focus:ring-blue-200'
apps\admin\components\landing\sections\ContactSection.tsx:187
:                {errors.message && <p className="mt-1 
text-sm text-red-500">{errors.message}</p>}
apps\admin\components\landing\sections\ContactSection.tsx:194
:                        submitStatus === 'success' ? 
'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
apps\admin\components\landing\sections\useDragDrop.ts:180:   
 dragOver: 'ring-2 ring-blue-500 ring-offset-2 bg-blue-50',
apps\admin\components\landing\sections\useDragDrop.ts:181:   
 dropIndicator: 'absolute left-0 right-0 h-1 bg-blue-500 
rounded-full',
apps\admin\components\landing\about-section.tsx:37:          
                  icon: <Layers className="h-10 w-10 
text-blue-500" />,
apps\admin\components\landing\about-section.tsx:42:          
                  icon: <Zap className="h-10 w-10 
text-yellow-500" />,
apps\admin\components\landing\about-section.tsx:47:          
                  icon: <Heart className="h-10 w-10 
text-red-500" />,
apps\admin\components\landing\dynamic-products-section.tsx:20
5:                        <span className="text-xs 
text-red-500">غير متوفر</span>
apps\admin\components\landing\dynamic-products-section.tsx:24
7:                        <span className="px-2 py-1 rounded 
text-xs text-white bg-red-500">
apps\admin\components\landing\dynamic-products-section.tsx:29
4:                    <p className="text-sm text-red-500 
font-medium">غير متوفر حالياً</p>
apps\admin\components\landing\features-section.tsx:18:       
 icon: <Bot className="h-8 w-8 text-blue-500" />,
apps\admin\components\landing\features-section.tsx:24:       
 icon: <Settings className="h-8 w-8 text-purple-500" />,
apps\admin\components\landing\features-section.tsx:30:       
 icon: <Clock className="h-8 w-8 text-pink-500" />,
apps\admin\components\landing\features-section.tsx:36:       
 icon: <GitBranch className="h-8 w-8 text-green-500" />,
apps\admin\components\landing\features-section.tsx:42:       
 icon: <BarChart3 className="h-8 w-8 text-orange-500" />,
apps\admin\components\landing\features-section.tsx:48:       
 icon: <ShieldCheck className="h-8 w-8 text-cyan-500" />,
apps\admin\components\landing\hero-section.tsx:20:           
     <div className="absolute top-[-10%] left-[-10%] w-[50%] 
h-[50%] bg-purple-500/10 rounded-full blur-[120px] 
animate-pulse" />
apps\admin\components\landing\hero-section.tsx:21:           
     <div className="absolute bottom-[-10%] right-[-10%] 
w-[50%] h-[50%] bg-blue-500/10 rounded-full blur-[120px] 
animate-pulse delay-1000" />
apps\admin\components\landing\hero-section.tsx:69:           
                     <CheckCircle className="h-4 w-4 
text-green-500" />
apps\admin\components\landing\hero-section.tsx:85:           
             className="absolute -top-12 -right-12 w-24 h-24 
bg-gradient-to-br from-yellow-400 to-orange-500 rounded-2xl 
opacity-20 blur-2xl"
apps\admin\components\landing\hero-section.tsx:93:           
             className="absolute -bottom-12 -left-12 w-32 
h-32 bg-gradient-to-br from-blue-400 to-cyan-500 
rounded-full opacity-20 blur-2xl"
apps\admin\components\landing\integration-section.tsx:15:    
        <div className="absolute top-1/2 left-0 w-full 
h-[500px] -translate-y-1/2 bg-gradient-to-r from-green-500/5 
to-emerald-500/5 -skew-y-6 transform" />
apps\admin\components\landing\integration-section.tsx:22:    
                        تواصل عبر <span 
className="text-green-500">واتساب</span> <br />
apps\admin\components\landing\integration-section.tsx:39:    
                                <div 
className="flex-shrink-0 w-6 h-6 rounded-full 
bg-green-500/10 flex items-center justify-center">
apps\admin\components\landing\integration-section.tsx:40:    
                                    <Zap className="w-3 h-3 
text-green-600" />
apps\admin\components\landing\integration-section.tsx:47:    
                    <Button className="rounded-full 
bg-green-600 hover:bg-green-700 text-white px-8 font-sans">
apps\admin\components\landing\integration-section.tsx:109:   
                                 <div className="w-10 h-10 
rounded-full bg-yellow-500/20 flex items-center 
justify-center">
apps\admin\components\landing\integration-section.tsx:110:   
                                     <Zap className="h-5 w-5 
text-yellow-600" />
apps\admin\components\landing\integration-section.tsx:114:   
                                     <p className="text-lg 
font-bold text-green-500 font-sans" dir="ltr">{"< 1min"}</p>
apps\admin\components\landing\landing-footer.tsx:28:         
                   <span className="text-xl font-bold 
bg-clip-text text-transparent bg-gradient-to-r from-primary 
to-blue-600 font-sans">
apps\admin\components\landing\landing-login-form.tsx:54:     
           <h3 className="text-xl font-semibold bg-clip-text 
text-transparent bg-gradient-to-r from-primary to-purple-600 
font-sans">
apps\admin\components\landing\landing-login-form.tsx:86:     
               className="w-full bg-gradient-to-r 
from-primary to-purple-600 hover:opacity-90 
transition-opacity font-sans"
apps\admin\components\landing\landing-navbar.tsx:73:         
                   <span className="text-xl font-bold 
bg-clip-text text-transparent bg-gradient-to-r from-primary 
to-blue-600 dark:text-white dark:bg-none font-sans">
apps\admin\components\manager\incoming-escalations.tsx:35:   
 ok: { color: 'bg-emerald-100 text-emerald-700 
dark:bg-emerald-900/30 dark:text-emerald-300', label: 'ضمن 
SLA' },
apps\admin\components\manager\incoming-escalations.tsx:36:   
 warning: { color: 'bg-amber-100 text-amber-700 
dark:bg-amber-900/30 dark:text-amber-300', label: 'تحذير' },
apps\admin\components\manager\incoming-escalations.tsx:37:   
 breached: { color: 'bg-rose-100 text-rose-700 
dark:bg-rose-900/30 dark:text-rose-300', label: 'خرق SLA' },
apps\admin\components\manager\incoming-escalations.tsx:96:   
                     <ArrowUpRight className="h-5 w-5 
text-orange-500" />
apps\admin\components\manager\incoming-escalations.tsx:119:  
                      <div className="rounded-full 
bg-emerald-100 p-3 mb-3 dark:bg-emerald-900/30">
apps\admin\components\manager\incoming-escalations.tsx:120:  
                          <ArrowUpRight className="h-6 w-6 
text-emerald-600" />
apps\admin\components\manager\incoming-escalations.tsx:122:  
                      <p className="font-medium 
text-emerald-600">لا توجد تذاكر مصعدة</p>
apps\admin\components\manager\incoming-escalations.tsx:141:  
                                      escalation.sla_status 
=== 'breached' ? 'bg-rose-500' :
apps\admin\components\manager\incoming-escalations.tsx:142:  
                                      escalation.sla_status 
=== 'warning' ? 'bg-amber-500' : 'bg-emerald-500'
apps\admin\components\manager\incoming-escalations.tsx:188:  
                                          <Badge 
variant="outline" className="border-orange-300 
text-orange-600 text-xs">
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:249:                    <Alert 
className="border-blue-200 bg-blue-50">
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:250:                        <Info className="h-4 w-4 
text-blue-600" />
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:253:                                <p 
className="font-medium text-blue-800">الإعدادات العامة (من 
المسؤول)</p>
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:254:                                <div 
className="grid grid-cols-2 gap-2 text-blue-700">
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:273:                        <Clock className="h-5 w-5 
text-blue-600 dark:text-blue-400" />
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:285:                                    <span 
className="text-[10px] bg-amber-100 text-amber-800 
dark:bg-amber-900/30 dark:text-amber-300 px-2 py-0.5 
rounded-full border border-amber-200 
dark:border-amber-800">تخصيص</span>
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:303:                                    <p 
className="text-[11px] text-amber-600 dark:text-amber-400 
mt-1 flex items-center gap-1">
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:316:                                    <span 
className="text-[10px] bg-amber-100 text-amber-800 
dark:bg-amber-900/30 dark:text-amber-300 px-2 py-0.5 
rounded-full border border-amber-200 
dark:border-amber-800">تخصيص</span>
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:318:                                    <span 
className="text-[10px] bg-blue-50 text-blue-700 
dark:bg-blue-900/30 dark:text-blue-300 px-2 py-0.5 
rounded-full border border-blue-200 
dark:border-blue-800">تلقائي: {globalSettings ? 
globalSettings.escalation_cooldown_hours * 60 : 60} 
دقيقة</span>
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:346:                        <GitPullRequest 
className="h-5 w-5 text-purple-600 dark:text-purple-400" />
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:377:                                            <span 
className="ml-2 flex h-2 w-2 rounded-full bg-green-500 
shadow-sm shadow-green-200 dark:shadow-none" />
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:383:                        <div className="flex 
items-center gap-2 text-xs text-muted-foreground 
bg-blue-50/50 dark:bg-blue-900/20 p-2 rounded border 
border-blue-100 dark:border-blue-800">
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:384:                            <Info className="h-3 
w-3 text-blue-500 dark:text-blue-400" />
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:393:                        <Shield className="h-5 
w-5 text-green-600 dark:text-green-400" />
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:421:                                    
<ArrowLeftRight className="h-4 w-4 text-blue-500" />
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:459:                                    <Zap 
className="h-3 w-3 text-amber-500" />
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:477:                        <Bell className="h-5 w-5 
text-amber-600 dark:text-amber-400" />
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:487:                                ? 'bg-amber-50 
border-amber-200 dark:bg-amber-900/20 dark:border-amber-800'
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:488:                                : 'bg-white 
border-border hover:border-amber-200 dark:bg-card 
dark:hover:border-amber-800'}
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:493:                                
className="data-[state=checked]:bg-amber-600 
data-[state=checked]:border-amber-600"
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:504:                                ? 'bg-amber-50 
border-amber-200 dark:bg-amber-900/20 dark:border-amber-800'
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:505:                                : 'bg-white 
border-border hover:border-amber-200 dark:bg-card 
dark:hover:border-amber-800'}
apps\admin\components\manager\manager-escalation-settings-pan
el.tsx:510:                                
className="data-[state=checked]:bg-amber-600 
data-[state=checked]:border-amber-600"
apps\admin\components\manager\pending-escalation-requests.tsx
:197:                            <Check className="h-5 w-5 
text-green-500" />
apps\admin\components\manager\pending-escalation-requests.tsx
:213:                        <Clock className="h-5 w-5 
text-amber-500" />
apps\admin\components\manager\pending-escalation-requests.tsx
:233:                                            
<ArrowUpRight className="h-4 w-4 text-orange-500" />
apps\admin\components\manager\pending-escalation-requests.tsx
:246:                                            
className="text-green-600 hover:text-green-700 
hover:bg-green-50"
apps\admin\components\manager\pending-escalation-requests.tsx
:260:                                            
className="text-red-600 hover:text-red-700 hover:bg-red-50"
apps\admin\components\manager\pending-escalation-requests.tsx
:307:                    <Alert className="border-amber-200 
bg-amber-50">
apps\admin\components\manager\pending-escalation-requests.tsx
:308:                        <AlertTriangle className="h-4 
w-4 text-amber-600" />
apps\admin\components\manager\pending-escalation-requests.tsx
:309:                        <AlertDescription 
className="text-amber-800">
apps\admin\components\manager\pending-status-review-panel.tsx
:206:                        <Clock className="h-5 w-5 
text-amber-500" />
apps\admin\components\manager\pending-status-review-panel.tsx
:225:                            <Clock className="h-5 w-5 
text-amber-500" />
apps\admin\components\manager\pending-status-review-panel.tsx
:228:                                <Badge 
variant="secondary" className="bg-amber-100 text-amber-700 
dark:bg-amber-900/30 dark:text-amber-300">
apps\admin\components\manager\pending-status-review-panel.tsx
:254:                                    className="border 
rounded-lg p-3 space-y-2 bg-amber-50/50 dark:bg-amber-950/10 
border-amber-200 dark:border-amber-800"
apps\admin\components\manager\pending-status-review-panel.tsx
:302:                                            
className="text-red-600 hover:text-red-700 hover:bg-red-50 
dark:hover:bg-red-950/20"
apps\admin\components\manager\pending-status-review-panel.tsx
:312:                                            
className="text-blue-600 hover:text-blue-700 
hover:bg-blue-50 dark:hover:bg-blue-950/20"
apps\admin\components\manager\pending-status-review-panel.tsx
:332:                            <XCircle className="h-5 w-5 
text-red-500" />
apps\admin\components\manager\pending-status-review-panel.tsx
:380:                            <UserPlus className="h-5 
w-5 text-blue-500" />
apps\admin\components\manager\team-status-permissions-panel.t
sx:129:                            <ShieldCheck 
className="h-5 w-5 text-blue-500" />
apps\admin\components\manager\team-status-permissions-panel.t
sx:137:                        <Badge variant="outline" 
className="bg-amber-50 text-amber-700 border-amber-200">
apps\admin\components\manager\team-status-permissions-panel.t
sx:147:                        <Clock className="h-5 w-5 
text-amber-500 mt-0.5" />
apps\admin\components\manager\team-status-permissions-panel.t
sx:171:                        <XCircle className="h-5 w-5 
text-red-500 mt-0.5" />
apps\admin\components\manager\team-status-permissions-panel.t
sx:175:                                <Badge 
variant="outline" className="text-xs bg-red-50 text-red-700 
border-red-200">
apps\admin\components\manager\team-status-permissions-panel.t
sx:181:                                <strong 
className="text-amber-600"> يُنصح بإبقاء هذا معطلاً</strong> 
لضمان مراجعة المدير.
apps\admin\components\manager\team-status-permissions-panel.t
sx:197:                    <div className="flex items-start 
gap-2 p-3 rounded-md bg-amber-50 dark:bg-amber-950/20 border 
border-amber-200 dark:border-amber-800 text-sm">
apps\admin\components\manager\team-status-permissions-panel.t
sx:198:                        <AlertTriangle className="h-4 
w-4 text-amber-600 mt-0.5" />
apps\admin\components\manager\team-status-permissions-panel.t
sx:199:                        <div 
className="text-amber-700 dark:text-amber-300">
apps\admin\components\manager\team-status-permissions-panel.t
sx:213:                            hasChanges && 
"bg-blue-600 hover:bg-blue-700"
apps\admin\components\manager\ticket-detail-modal.tsx:161:   
 in_progress: { label: 'قيد المعالجة', color: 'bg-amber-500' 
},
apps\admin\components\manager\ticket-detail-modal.tsx:162:   
 pending: { label: 'معلقة', color: 'bg-orange-500' },
apps\admin\components\manager\ticket-detail-modal.tsx:200:   
         return { status: 'warning', label: 
`${hoursRemaining.toFixed(0)}س عمل متبقية`, color: 
'text-amber-500' }
apps\admin\components\manager\ticket-detail-modal.tsx:217:   
     return { status: 'warning', label: `${hoursRemaining}س 
متبقية`, color: 'text-amber-500' }
apps\admin\components\manager\ticket-detail-modal.tsx:252:   
     else if (percentage > 80) color = 'text-amber-500 
bg-amber-500'
apps\admin\components\manager\ticket-detail-modal.tsx:253:   
     else if (percentage > 60) color = 'text-amber-500 
bg-amber-500'
apps\admin\components\manager\ticket-detail-modal.tsx:265:   
 else if (percentage > 80) color = 'text-amber-500 
bg-amber-500'
apps\admin\components\manager\ticket-detail-modal.tsx:266:   
 else if (percentage > 60) color = 'text-amber-500 
bg-amber-500'
apps\admin\components\manager\ticket-detail-modal.tsx:504:   
                                         <div className="p-3 
rounded-lg bg-red-500/10 border border-red-500/30">
apps\admin\components\manager\ticket-detail-modal.tsx:506:   
                                                 
<AlertTriangle className="h-4 w-4 text-red-500 shrink-0 
mt-0.5" />
apps\admin\components\manager\ticket-detail-modal.tsx:508:   
                                                     <h4 
className="font-medium text-red-600 dark:text-red-400 
text-sm">
apps\admin\components\manager\ticket-detail-modal.tsx:767:   
                                                     
<History className="h-4 w-4 text-amber-500" />
apps\admin\components\manager\ticket-detail-modal.tsx:787:   
                                                             
    className="p-3 rounded-lg bg-amber-500/5 
dark:bg-amber-500/10 border border-amber-500/20"
apps\admin\components\manager\ticket-detail-modal.tsx:790:   
                                                             
        <ArrowUpRight className="h-4 w-4 text-amber-600 
dark:text-amber-400" />
apps\admin\components\manager\ticket-detail-modal.tsx:842:   
                                                     
className="p-3 rounded-lg bg-violet-50 dark:bg-violet-900/20 
border border-violet-200 dark:border-violet-800 
cursor-pointer hover:bg-violet-100 
dark:hover:bg-violet-900/30 transition-colors"
apps\admin\components\manager\ticket-detail-modal.tsx:857:   
                                                             
<Bot className="h-4 w-4 text-violet-600" />
apps\admin\components\manager\ticket-detail-modal.tsx:858:   
                                                             
<span className="text-sm font-medium text-violet-700 
dark:text-violet-300">
apps\admin\components\manager\ticket-detail-modal.tsx:861:   
                                                             
<Badge variant="outline" className="text-xs bg-violet-100 
dark:bg-violet-900/40 border-violet-300">
apps\admin\components\manager\ticket-detail-modal.tsx:865:   
                                                         
<ExternalLink className="h-4 w-4 text-violet-500" />
apps\admin\components\manager\ticket-detail-modal.tsx:878:   
                                                 
className="p-3 rounded-lg bg-blue-50 dark:bg-blue-900/20 
border border-blue-200 dark:border-blue-800 cursor-pointer 
hover:bg-blue-100 dark:hover:bg-blue-900/30 
transition-colors"
apps\admin\components\manager\ticket-detail-modal.tsx:886:   
                                                         
<MessageSquare className="h-4 w-4 text-blue-600" />
apps\admin\components\manager\ticket-detail-modal.tsx:887:   
                                                         
<span className="text-sm font-medium text-blue-700 
dark:text-blue-300">
apps\admin\components\manager\ticket-detail-modal.tsx:891:   
                                                     
<ExternalLink className="h-4 w-4 text-blue-500" />
apps\admin\components\manager\transfer-history.tsx:25:    
pending: { label: 'قيد الانتظار', color: 'bg-yellow-100 
text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300', 
icon: Clock },
apps\admin\components\manager\transfer-history.tsx:26:    
approved: { label: 'مقبول', color: 'bg-green-100 
text-green-700 dark:bg-green-900/30 dark:text-green-300', 
icon: Check },
apps\admin\components\manager\transfer-history.tsx:27:    
rejected: { label: 'مرفوض', color: 'bg-red-100 text-red-700 
dark:bg-red-900/30 dark:text-red-300', icon: X },
apps\admin\components\realtime\connection-indicator.tsx:40:  
        color: 'bg-yellow-500 animate-pulse',
apps\admin\components\realtime\notification-center.tsx:70:   
     bg: 'bg-yellow-500/10', 
apps\admin\components\realtime\notification-center.tsx:71:   
     text: 'text-yellow-600 dark:text-yellow-400', 
apps\admin\components\realtime\notification-center.tsx:72:   
     border: 'border-yellow-500/20',
apps\admin\components\realtime\notification-center.tsx:76:   
     bg: 'bg-orange-500/10', 
apps\admin\components\realtime\notification-center.tsx:77:   
     text: 'text-orange-600 dark:text-orange-400', 
apps\admin\components\realtime\notification-center.tsx:78:   
     border: 'border-orange-500/20',
apps\admin\components\shared\conversation\message-bubble.tsx:
151:                                className="text-[10px] 
py-0 h-4 gap-0.5 bg-amber-50 border-amber-200 text-amber-700 
dark:bg-amber-900/30 dark:border-amber-700 
dark:text-amber-400"
apps\admin\components\shared\conversation\message-bubble.tsx:
209:                            isInternal && "bg-amber-50 
border border-amber-200 dark:bg-amber-900/30 
dark:border-amber-700",
apps\admin\components\shared\conversation\message-input.tsx:2
10:                    isInternal && "bg-amber-50 
border-amber-200 dark:bg-amber-900/20 dark:border-amber-700"
apps\admin\components\shared\conversation\message-input.tsx:2
25:                    <div className="flex items-center 
gap-1.5 px-3 pt-2 text-xs text-amber-700 
dark:text-amber-400">
apps\admin\components\shared\conversation\message-input.tsx:2
41:                        isInternal && 
"placeholder:text-amber-600/60"
apps\admin\components\shared\conversation\message-input.tsx:3
31:                                    isInternal && 
"bg-amber-500 hover:bg-amber-600 text-white"
apps\admin\components\shared\messages\message-bubble.tsx:73: 
             <Badge variant="outline" className="text-xs 
py-0 gap-1 bg-amber-500/10 border-amber-500/20 
text-amber-600 dark:text-amber-400">
apps\admin\components\shared\messages\message-bubble.tsx:89: 
         isInternal && "bg-amber-500/5 border 
border-amber-500/20",
apps\admin\components\shared\messages\message-input.tsx:98:  
      isInternal && "bg-amber-500/5 border-amber-500/20"
apps\admin\components\shared\messages\message-input.tsx:121: 
               isInternal && "bg-amber-500/10 text-amber-600 
hover:bg-amber-500/20 dark:text-amber-400"
apps\admin\components\shared\messages\message-input.tsx:163: 
       <p className="text-xs text-amber-600 
dark:text-amber-400 flex items-center gap-1">
apps\admin\components\shared\sla\sla-badge.tsx:41:        
isCritical && "bg-amber-500/10 text-amber-600 
border-amber-500/20 dark:text-amber-400",
apps\admin\components\shared\sla\sla-badge.tsx:42:        
isWarning && "bg-amber-500/5 text-amber-600 
border-amber-500/10 dark:text-amber-400",
apps\admin\components\shared\sla\sla-timer.tsx:101:    
warning: 'bg-amber-500/10 text-amber-600 border-amber-500/20 
dark:text-amber-400',
apps\admin\components\shared\sla\sla-timer.tsx:121:        
status === 'warning' && "text-amber-600 dark:text-amber-400",
apps\admin\components\shared\tickets\ticket-card.tsx:178:    
in_progress: { label: 'قيد المعالجة', className: 
'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
apps\admin\components\shared\tickets\ticket-card.tsx:179:    
pending: { label: 'معلقة', className: 'bg-orange-500/10 
text-orange-600 dark:text-orange-400' },
apps\admin\components\shared\tickets\ticket-priority-badge.ts
x:21:    defaultClass: 'bg-orange-500/10 text-orange-600 
border-orange-500/20 dark:text-orange-400',
apps\admin\components\shared\tickets\ticket-priority-badge.ts
x:25:    defaultClass: 'bg-amber-500/10 text-amber-600 
border-amber-500/20 dark:text-amber-400',
apps\admin\components\shared\tickets\ticket-status-badge.tsx:
11:    className: 'bg-amber-500/10 text-amber-600 
hover:bg-amber-500/10 dark:text-amber-400',
apps\admin\components\shared\tickets\ticket-status-badge.tsx:
15:    className: 'bg-orange-500/10 text-orange-600 
hover:bg-orange-500/10 dark:text-orange-400',
apps\admin\components\shared\performance-monitor-display.tsx:
42:        className="fixed bottom-4 right-4 bg-blue-600 
text-white px-3 py-2 rounded-lg shadow-lg text-xs font-mono 
hover:bg-blue-700 z-50"
apps\admin\components\shared\performance-monitor-display.tsx:
71:              <div className={`text-lg font-bold 
${summary.averageTime < 500 ? 'text-green-400' : 
'text-yellow-400'}`}>
apps\admin\components\shared\performance-monitor-display.tsx:
80:              <div className={`text-lg font-bold 
${summary.p95Time < 500 ? 'text-green-400' : 
'text-red-400'}`}>
apps\admin\components\shared\performance-monitor-display.tsx:
86:              <div className="text-lg font-bold 
text-red-400">{summary.slowNavigations}</div>
apps\admin\components\shared\performance-monitor-display.tsx:
93:              <div className={`text-lg font-bold 
${summary.cacheHitRate > 50 ? 'text-green-400' : 
'text-yellow-400'}`}>
apps\admin\components\shared\performance-monitor-display.tsx:
99:              <div className={`text-lg font-bold 
${summary.totalErrors === 0 ? 'text-green-400' : 
'text-red-400'}`}>
apps\admin\components\shared\performance-monitor-display.tsx:
110:                  className={`h-2 rounded-full 
${summary.p95Time < 500 ? 'bg-green-400' : 'bg-red-400'}`}
apps\admin\components\shared\tickets-table.tsx:98:    
in_progress: { label: 'قيد المعالجة', color: 'bg-amber-100 
text-amber-700 dark:bg-amber-900/30 dark:text-amber-300', 
icon: Loader2 },
apps\admin\components\shared\tickets-table.tsx:99:    
pending: { label: 'معلقة', color: 'bg-orange-100 
text-orange-700 dark:bg-orange-900/30 dark:text-orange-300', 
icon: Clock },
apps\admin\components\shared\tickets-table.tsx:108:    api: 
{ label: 'API', icon: Code, color: 'text-purple-600' },
apps\admin\components\shared\tickets-table.tsx:109:    chat: 
{ label: 'محادثة', icon: MessageSquare, color: 
'text-cyan-600' },
apps\admin\components\shared\tickets-table.tsx:111:    
whatsapp: { label: 'واتساب', icon: Phone, color: 
'text-emerald-600' },
apps\admin\components\shared\tickets-table.tsx:113:    
instagram: { label: 'انستغرام', icon: Instagram, color: 
'text-pink-600' },
apps\admin\components\shared\tickets-table.tsx:114:    
telegram: { label: 'تليجرام', icon: Send, color: 
'text-sky-500' },
apps\admin\components\shared\tickets-table.tsx:121:    high: 
{ label: 'عالي', color: 'bg-orange-500 text-white' },
apps\admin\components\shared\tickets-table.tsx:122:    
medium: { label: 'متوسط', color: 'bg-amber-500 text-white' },
apps\admin\components\shared\tickets-table.tsx:146:    if 
(hours < 2) return { status: 'critical', label: 
isOutsideHours ? 'حرج (متوقف)' : 'حرج', color: 
'text-orange-600 font-semibold', bgColor: 'bg-orange-50 
dark:bg-orange-900/20', isOutsideHours }
apps\admin\components\shared\tickets-table.tsx:147:    if 
(hours < 8) return { status: 'warning', label: 
isOutsideHours ? 'قريب (متوقف)' : 'قريب', color: 
'text-amber-600', bgColor: 'bg-amber-50 
dark:bg-amber-900/20', isOutsideHours }
apps\admin\components\sla\dual-sla-timer.tsx:230:            
        color: 'text-amber-600', 
apps\admin\components\sla\dual-sla-timer.tsx:231:            
        bgColor: 'bg-amber-50 dark:bg-amber-950/20',
apps\admin\components\sla\dual-sla-timer.tsx:232:            
        borderColor: 'border-amber-200',
apps\admin\components\sla\dual-sla-timer.tsx:233:            
        progressColor: 'bg-amber-500',
apps\admin\components\sla\dual-sla-timer.tsx:239:            
        color: 'text-orange-600', 
apps\admin\components\sla\dual-sla-timer.tsx:240:            
        bgColor: 'bg-orange-50 dark:bg-orange-950/20',
apps\admin\components\sla\dual-sla-timer.tsx:241:            
        borderColor: 'border-orange-200',
apps\admin\components\sla\dual-sla-timer.tsx:242:            
        progressColor: 'bg-orange-500',
apps\admin\components\sla\sla-extension-list.tsx:82:         
       return <Badge variant="outline" 
className="bg-amber-50 text-amber-700 border-amber-200">قيد 
الانتظار</Badge>
apps\admin\components\sla\sla-extension-list.tsx:97:         
       return <AlertCircle className="h-4 w-4 
text-amber-500" />
apps\admin\components\sla\sla-extension-list.tsx:164:        
                                ? "cursor-pointer 
hover:bg-muted/50 border-amber-200 bg-amber-50/30" 
apps\admin\components\sla\sla-extension-request-dialog.tsx:21
4:                    <div className="flex items-start gap-2 
p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 
dark:border-amber-800 rounded-lg text-sm">
apps\admin\components\sla\sla-extension-request-dialog.tsx:21
5:                        <AlertTriangle className="h-4 w-4 
text-amber-600 mt-0.5 flex-shrink-0" />
apps\admin\components\sla\sla-extension-request-dialog.tsx:21
6:                        <div className="text-amber-800 
dark:text-amber-200">
apps\admin\components\sla\sla-extension-timeline.tsx:75:     
           return <AlertCircle className="h-4 w-4 
text-amber-500" />
apps\admin\components\sla\sla-extension-timeline.tsx:97:     
       case 'pending': return 'bg-amber-50 text-amber-700 
border-amber-200'
apps\admin\components\sla\sla-extension-timeline.tsx:145:    
                                request.status === 'pending' 
&& "bg-amber-500",
apps\admin\components\system-admins\admin-details-panel.tsx:4
32:                                    <Shield 
className="h-5 w-5 text-amber-600" />
apps\admin\components\system-admins\admin-details-panel.tsx:4
40:                                <div className="flex 
items-center gap-3 p-4 bg-amber-50 dark:bg-amber-900/20 
border border-amber-200 dark:border-amber-800 rounded-lg">
apps\admin\components\system-admins\admin-details-panel.tsx:4
41:                                    <Lock className="h-5 
w-5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
apps\admin\components\system-admins\admin-details-panel.tsx:4
43:                                        <p 
className="text-sm font-medium text-amber-900 
dark:text-amber-100">
apps\admin\components\system-admins\admin-details-panel.tsx:4
46:                                        <p 
className="text-sm text-amber-700 dark:text-amber-300 mt-1">
apps\admin\components\system-admins\admin-details-panel.tsx:5
01:                                            
<AlertTriangle className="h-4 w-4 text-amber-500" />
apps\admin\components\system-admins\admin-details-panel.tsx:5
90:                                <div className="flex 
items-center justify-between p-4 border rounded-lg 
border-amber-200 bg-amber-50 dark:bg-amber-950/20 
dark:border-amber-800">
apps\admin\components\system-admins\admin-details-panel.tsx:5
92:                                        <p 
className="font-medium text-amber-800 
dark:text-amber-200">إعادة تعيين MFA</p>
apps\admin\components\system-admins\admin-details-panel.tsx:5
93:                                        <p 
className="text-sm text-amber-700 dark:text-amber-300">
apps\admin\components\system-admins\admin-permissions-editor.
tsx:230:                <div className="flex items-center 
gap-2 p-3 bg-amber-50 dark:bg-amber-950/20 rounded-lg border 
border-amber-200 dark:border-amber-800">
apps\admin\components\system-admins\admin-permissions-editor.
tsx:231:                    <Shield className="h-4 w-4 
text-amber-600" />
apps\admin\components\system-admins\admin-permissions-editor.
tsx:232:                    <p className="text-xs 
text-amber-700 dark:text-amber-400">
apps\admin\components\system-admins\admin-stats-cards.tsx:127
:            color: "text-amber-600 dark:text-amber-400",
apps\admin\components\system-admins\admin-stats-cards.tsx:128
:            bgColor: "bg-amber-500/10",
apps\admin\components\system-admins\admin-tenant-assignments.
tsx:50:    enterprise: "bg-amber-500/10 text-amber-600 
dark:text-amber-400",
apps\admin\components\system-admins\admin-tenant-assignments.
tsx:216:                    <Badge className="bg-amber-100 
text-amber-800 dark:bg-amber-900 dark:text-amber-200">
apps\admin\components\system-admins\bulk-actions-toolbar.tsx:
147:                        <Ban className="ml-2 h-4 w-4 
text-amber-600" />
apps\admin\components\teams\escalation-settings-panel.tsx:228
:                                    <p className="text-xs 
text-amber-600 mt-1">
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:152:            verified: { label: 'تم 
التحقق', icon: <CheckCircle2 className="h-4 w-4" />, color: 
'text-green-600 bg-green-50' },
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:153:            active: { label: 'نشط', icon: 
<Shield className="h-4 w-4" />, color: 'text-green-600 
bg-green-50' },
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:154:            pending: { label: 'قيد 
الانتظار', icon: <Clock className="h-4 w-4" />, color: 
'text-yellow-600 bg-yellow-50' },
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:155:            failed: { label: 'فشل', icon: 
<XCircle className="h-4 w-4" />, color: 'text-red-600 
bg-red-50' },
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:156:            expired: { label: 'منتهي', 
icon: <XCircle className="h-4 w-4" />, color: 'text-red-600 
bg-red-50' },
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:157:            error: { label: 'خطأ', icon: 
<XCircle className="h-4 w-4" />, color: 'text-red-600 
bg-red-50' },
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:284:                            <div 
className="space-y-4 p-4 rounded-lg border border-yellow-200 
bg-yellow-50/50">
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:285:                                <h4 
className="font-semibold text-yellow-800 flex items-center 
gap-2">
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:289:                                <p 
className="text-sm text-yellow-700">
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:294:                                <div 
className="bg-white rounded-md p-3 border border-yellow-200">
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:296:                                        
<span className="text-xs font-semibold text-yellow-700 
uppercase">سجل CNAME</span>
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:323:                                <div 
className="bg-white rounded-md p-3 border border-yellow-200">
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:325:                                        
<span className="text-xs font-semibold text-yellow-700 
uppercase">سجل TXT (اختياري - للتحقق)</span>
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:353:                                <p 
className="text-xs text-yellow-600">
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:361:                            <div 
className="p-4 rounded-lg border border-green-200 
bg-green-50/50">
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:362:                                <div 
className="flex items-center gap-2 text-green-700">
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:366:                                <p 
className="text-sm text-green-600 mt-1">
apps\admin\components\tenants\tabs\landing-page\custom-domain
-settings.tsx:379:                                    <p 
className="text-xs text-green-500 mt-1">
apps\admin\components\tenants\tabs\landing-page\header-settin
gs.tsx:277:                                <Sun 
className="h-4 w-4 text-yellow-500" />
apps\admin\components\tenants\tabs\landing-page\header-settin
gs.tsx:279:                                <Moon 
className="h-4 w-4 text-blue-500" />
apps\admin\components\tenants\tabs\landing-page\header-settin
gs.tsx:297:                            <Globe className="h-5 
w-5 text-green-500" />
apps\admin\components\tenants\tabs\landing-page\preview-panel
.tsx:119:                        isPublished ? "bg-green-100 
text-green-700" : "bg-yellow-100 text-yellow-700"
apps\admin\components\tenants\tabs\landing-page\section-build
er.tsx:241:                                                
<span className="px-2 py-0.5 rounded-full text-xs 
bg-blue-100 text-blue-700 flex items-center gap-1">
apps\admin\components\tenants\tabs\landing-page\section-build
er.tsx:247:                                                
<span className="px-2 py-0.5 rounded-full text-xs 
bg-green-100 text-green-700">
apps\admin\components\tenants\tabs\landing-page\section-build
er.tsx:306:                                            
<Trash2 className="h-4 w-4 text-red-500" />
apps\admin\components\tenants\tabs\landing-page\section-item-
editors.tsx:145:                                    
className="h-6 w-6 text-red-500"
apps\admin\components\tenants\tabs\landing-page\section-item-
editors.tsx:227:                                    
className="h-6 w-6 text-red-500"
apps\admin\components\tenants\tabs\landing-page\section-item-
editors.tsx:304:                                    
className="h-6 w-6 text-red-500"
apps\admin\components\tenants\tabs\landing-page\section-item-
editors.tsx:341:                                             
           ? 'fill-yellow-400 text-yellow-400'
apps\admin\components\tenants\tabs\landing-page\section-item-
editors.tsx:409:                                    
className="h-6 w-6 text-red-500"
apps\admin\components\tenants\tabs\landing-page\section-item-
editors.tsx:481:                                    
className="h-6 w-6 text-red-500"
apps\admin\components\tenants\tabs\landing-page\section-item-
editors.tsx:602:                                        
className="h-6 w-6 text-red-500"
apps\admin\components\tenants\tabs\landing-page\section-item-
editors.tsx:669:                                            
className="h-8 w-8 text-red-500 flex-shrink-0"
apps\admin\components\tenants\tabs\landing-page\seo-settings.
tsx:156:                        <p className="text-blue-600 
text-lg hover:underline cursor-pointer">
apps\admin\components\tenants\tabs\landing-page\seo-settings.
tsx:159:                        <p className="text-green-600 
text-sm">
apps\admin\components\tenants\tabs\ai-credentials-tab.tsx:101
:    gemini: "bg-blue-100 text-blue-800 dark:bg-blue-900 
dark:text-blue-200",
apps\admin\components\tenants\tabs\ai-credentials-tab.tsx:102
:    groq: "bg-orange-100 text-orange-800 dark:bg-orange-900 
dark:text-orange-200",
apps\admin\components\tenants\tabs\ai-credentials-tab.tsx:103
:    openai: "bg-green-100 text-green-800 dark:bg-green-900 
dark:text-green-200",
apps\admin\components\tenants\tabs\ai-credentials-tab.tsx:104
:    anthropic: "bg-purple-100 text-purple-800 
dark:bg-purple-900 dark:text-purple-200",
apps\admin\components\tenants\tabs\ai-credentials-tab.tsx:318
:                    <div className="p-2 rounded-lg 
bg-gradient-to-br from-amber-500 to-orange-600">
apps\admin\components\tenants\tabs\ai-credentials-tab.tsx:389
:                                            <XCircle 
className="h-4 w-4 text-red-500" />
apps\admin\components\tenants\tabs\ai-credentials-tab.tsx:390
:                                            <span 
className="text-red-600">
apps\admin\components\tenants\tabs\ai-credentials-tab.tsx:396
:                                            <CheckCircle2 
className="h-4 w-4 text-green-500" />
apps\admin\components\tenants\tabs\ai-credentials-tab.tsx:397
:                                            <span 
className="text-green-600">يعمل</span>
apps\admin\components\tenants\tabs\ai-credentials-tab.tsx:401
:                                            <AlertCircle 
className="h-4 w-4 text-yellow-500" />
apps\admin\components\tenants\tabs\ai-credentials-tab.tsx:402
:                                            <span 
className="text-yellow-600">لم يُستخدم بعد</span>
apps\admin\components\tenants\tabs\ai-credentials-tab.tsx:437
:                                            
className="text-red-600 hover:text-red-700 hover:bg-red-50"
apps\admin\components\tenants\tabs\ai-credentials-tab.tsx:636
:                            className="bg-red-600 
hover:bg-red-700"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1153:   
                                             
className="bg-orange-600 hover:bg-orange-700"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1224:   
                                     className="h-6 text-xs 
text-amber-600 hover:text-amber-700"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1240:   
                             
className={limits?._overrides?.messagesPerDay ? 
"border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1243:   
                             <p className="text-xs 
text-amber-600">تجاوز للباقة</p>
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1253:   
                                     className="h-6 text-xs 
text-amber-600 hover:text-amber-700"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1269:   
                             
className={limits?._overrides?.messagesPerMonth ? 
"border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1272:   
                             <p className="text-xs 
text-amber-600">تجاوز للباقة</p>
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1282:   
                                     className="h-6 text-xs 
text-amber-600 hover:text-amber-700"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1298:   
                             
className={limits?._overrides?.aiTokensPerMonth ? 
"border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1301:   
                             <p className="text-xs 
text-amber-600">تجاوز للباقة</p>
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1311:   
                                     className="h-5 text-xs 
text-amber-600 hover:text-amber-700 px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1326:   
                             
className={limits?._overrides?.messagesPerMinute ? 
"border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1329:   
                             <p className="text-xs 
text-amber-600">تجاوز للباقة</p>
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1339:   
                                     className="h-5 text-xs 
text-amber-600 hover:text-amber-700 px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1354:   
                             
className={limits?._overrides?.messagesPerHour ? 
"border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1357:   
                             <p className="text-xs 
text-amber-600">تجاوز للباقة</p>
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1380:   
                                     className="h-6 text-xs 
text-amber-600 hover:text-amber-700"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1394:   
                             <SelectTrigger 
className={limits?._overrides?.primaryAiProvider ? 
"border-amber-300 bg-amber-50/30" : ""}>
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1405:   
                             <p className="text-xs 
text-amber-600">تجاوز للباقة</p>
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1416:   
                                         className="h-5 
text-xs text-amber-600 hover:text-amber-700 px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1432:   
                             
className={limits?._overrides?.fallbackEnabled ? 
"data-[state=checked]:bg-amber-500" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1442:   
                                     className="h-5 text-xs 
text-amber-600 hover:text-amber-700 px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1464:   
                             <p className="text-xs 
text-amber-600">تجاوز للباقة</p>
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1474:   
                                     className="h-5 text-xs 
text-amber-600 hover:text-amber-700 px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1489:   
                             
className={limits?._overrides?.maxResponseTokens ? 
"border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1492:   
                             <p className="text-xs 
text-amber-600">تجاوز للباقة</p>
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1515:   
                                     className="h-6 text-xs 
text-amber-600 hover:text-amber-700"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1529:   
                             <SelectTrigger 
className={limits?._overrides?.contentFilterLevel ? 
"border-amber-300 bg-amber-50/30" : ""}>
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1539:   
                             <p className="text-xs 
text-amber-600">تجاوز للباقة</p>
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1549:   
                                     className="h-5 text-xs 
text-amber-600 hover:text-amber-700 px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1565:   
                             
className={limits?._overrides?.autoEscalateAfterTurns ? 
"border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1568:   
                             <p className="text-xs 
text-amber-600">تجاوز للباقة</p>
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1579:   
                                         className="h-5 
text-xs text-amber-600 hover:text-amber-700 px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1595:   
                             
className={limits?._overrides?.escalateOnNegativeSentiment ? 
"data-[state=checked]:bg-amber-500" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1606:   
                                         className="h-5 
text-xs text-amber-600 hover:text-amber-700 px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1622:   
                             
className={limits?._overrides?.aiEnabled ? 
"data-[state=checked]:bg-amber-500" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1633:   
                                         className="h-5 
text-xs text-amber-600 hover:text-amber-700 px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1649:   
                             
className={limits?._overrides?.useOwnApiKeys ? 
"data-[state=checked]:bg-amber-500" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1680:   
                                             className="h-5 
text-xs text-amber-600 hover:text-amber-700 px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1692:   
                                     
className={limits?._overrides?.[key as keyof OverrideStatus] 
? "data-[state=checked]:bg-amber-500" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1713:   
                                             className="h-5 
text-xs text-amber-600 hover:text-amber-700 px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1725:   
                                     
className={limits?._overrides?.[key as keyof OverrideStatus] 
? "data-[state=checked]:bg-amber-500" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1746:   
                                             className="h-5 
text-xs text-amber-600 hover:text-amber-700 px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1758:   
                                     
className={limits?._overrides?.[key as keyof OverrideStatus] 
? "data-[state=checked]:bg-amber-500" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1777:   
                                             className="h-5 
text-xs text-amber-600 hover:text-amber-700 px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1789:   
                                     
className={limits?._overrides?.[key as keyof OverrideStatus] 
? "data-[state=checked]:bg-amber-500" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1828:   
                                                     
className="h-5 text-xs text-amber-600 hover:text-amber-700 
px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1840:   
                                             
className={limits?._overrides?.[key as keyof OverrideStatus] 
? "border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1851:   
                                                 
className="h-5 text-xs text-amber-600 hover:text-amber-700 
px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1863:   
                                         <SelectTrigger 
className={limits?._overrides?.embeddingProvider ? 
"border-amber-300 bg-amber-50/30" : ""}><SelectValue 
placeholder="الافتراضي" /></SelectTrigger>
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1895:   
                                                     
className="h-5 text-xs text-amber-600 hover:text-amber-700 
px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1910:   
                                             
className={limits?._overrides?.[key as keyof OverrideStatus] 
? "border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1936:   
                                                     
className="h-5 text-xs text-amber-600 hover:text-amber-700 
px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1948:   
                                             
className={limits?._overrides?.[key as keyof OverrideStatus] 
? "border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1979:   
                                                     
className="h-5 text-xs text-amber-600 hover:text-amber-700 
px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:1991:   
                                             
className={limits?._overrides?.[key as keyof OverrideStatus] 
? "border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:2002:   
                                                 
className="h-5 text-xs text-amber-600 hover:text-amber-700 
px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:2014:   
                                         
className={limits?._overrides?.relevanceThreshold ? 
"border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:2039:   
                                                     
className="h-5 text-xs text-amber-600 hover:text-amber-700 
px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:2051:   
                                             
className={limits?._overrides?.[key as keyof OverrideStatus] 
? "border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:2067:   
                                                     
className="h-5 text-xs text-amber-600 hover:text-amber-700 
px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:2079:   
                                             
className={limits?._overrides?.[key as keyof OverrideStatus] 
? "border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:2110:   
                                                     
className="h-5 text-xs text-amber-600 hover:text-amber-700 
px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:2122:   
                                             
className={limits?._overrides?.[key as keyof OverrideStatus] 
? "border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:2133:   
                                                 
className="h-5 text-xs text-amber-600 hover:text-amber-700 
px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:2145:   
                                         className={limits?._
overrides?.multiProblemConfidenceThreshold ? 
"border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:2170:   
                                                     
className="h-5 text-xs text-amber-600 hover:text-amber-700 
px-1"
apps\admin\components\tenants\tabs\ai-limits-tab.tsx:2182:   
                                             
className={limits?._overrides?.[key as keyof OverrideStatus] 
? "border-amber-300 bg-amber-50/30" : ""}
apps\admin\components\tenants\tabs\ai-platform-settings-tab.t
sx:114:    web: <Globe className="h-6 w-6 text-blue-600" />,
apps\admin\components\tenants\tabs\ai-platform-settings-tab.t
sx:115:    whatsapp: <MessageSquare className="h-6 w-6 
text-green-600" />,
apps\admin\components\tenants\tabs\ai-platform-settings-tab.t
sx:116:    messenger: <Facebook className="h-6 w-6 
text-blue-500" />,
apps\admin\components\tenants\tabs\ai-platform-settings-tab.t
sx:117:    instagram: <Instagram className="h-6 w-6 
text-pink-600" />,
apps\admin\components\tenants\tabs\ai-platform-settings-tab.t
sx:118:    telegram: <Send className="h-6 w-6 text-blue-400" 
/>,
apps\admin\components\tenants\tabs\ai-platform-settings-tab.t
sx:336:                        <div className="p-2 
rounded-lg bg-gradient-to-br from-purple-500 to-blue-500">
apps\admin\components\tenants\tabs\ai-platform-settings-tab.t
sx:375:                                                      
      <Badge className="text-xs font-normal bg-green-500">
apps\admin\components\tenants\tabs\ai-platform-settings-tab.t
sx:893:                                    <div 
className="rounded-lg border p-4 bg-amber-50 
dark:bg-amber-950/20">
apps\admin\components\tenants\tabs\ai-platform-settings-tab.t
sx:895:                                            
<AlertCircle className="h-5 w-5 text-amber-600 shrink-0" />
apps\admin\components\tenants\tabs\ai-platform-settings-tab.t
sx:897:                                                <p 
className="text-sm font-medium text-amber-800 
dark:text-amber-200">
apps\admin\components\tenants\tabs\ai-platform-settings-tab.t
sx:900:                                                <p 
className="text-xs text-amber-700 dark:text-amber-300">
apps\admin\components\tenants\tabs\business-settings-tab.tsx:
171:                <div className="p-4 rounded-lg 
bg-blue-50 border border-blue-200 dark:bg-blue-950 
dark:border-blue-800 mb-6">
apps\admin\components\tenants\tabs\business-settings-tab.tsx:
172:                    <h4 className="font-semibold 
text-blue-800 dark:text-blue-200 mb-2">كيف تؤثر إعدادات 
العمل على التذاكر</h4>
apps\admin\components\tenants\tabs\business-settings-tab.tsx:
173:                    <ul className="list-disc list-inside 
text-sm text-blue-700 dark:text-blue-300 space-y-1">
apps\admin\components\tenants\tabs\escalation-settings-tab.ts
x:661:                        <DialogTitle className="flex 
items-center gap-2 text-amber-600">
apps\admin\components\tenants\tabs\integrations-tab.tsx:60:  
          icon: <Facebook className="h-6 w-6 text-blue-600" 
/>,
apps\admin\components\tenants\tabs\integrations-tab.tsx:69:  
          icon: <Send className="h-6 w-6 text-blue-500" />,
apps\admin\components\tenants\tabs\integrations-tab.tsx:78:  
          icon: <Instagram className="h-6 w-6 text-pink-600" 
/>,
apps\admin\components\tenants\tabs\integrations-tab.tsx:327: 
                                                   
className={`text-xs font-normal ${integration.status === 
"connected" ? "bg-green-500" : ""}`}
apps\admin\components\tenants\tabs\landing-page-tab.tsx:389: 
                       : 'bg-amber-500/10 text-amber-600 
dark:text-amber-400'
apps\admin\components\tenants\tabs\products-tab.tsx:251:     
                   <Star className="h-4 w-4 text-amber-500 
fill-amber-500" />
apps\admin\components\tenants\tabs\products-tab.tsx:373:     
                   <Star className="h-4 w-4 text-amber-500 
fill-amber-500" />
apps\admin\components\tenants\tabs\service-catalog-tab.tsx:23
0:                        <Star className="h-4 w-4 
text-amber-500 fill-amber-500" />
apps\admin\components\tenants\tabs\team-management-tab.tsx:40
3:                                            
team.has_manager ? "bg-primary/10" : "bg-amber-500/20"
apps\admin\components\tenants\tabs\team-management-tab.tsx:40
7:                                                
team.has_manager ? "text-primary" : "text-amber-600"
apps\admin\components\tenants\tabs\team-management-tab.tsx:41
5:                                                    <Badge 
variant="outline" className="text-amber-600 border-amber-400 
bg-amber-50 text-xs">
apps\admin\components\tenants\tabs\team-management-tab.tsx:53
0:                                                           
         <Badge variant="default" className="text-xs 
bg-amber-500 hover:bg-amber-600">
apps\admin\components\tenants\tabs\team-management-tab.tsx:53
9:                                                           
                 member.role_in_team === 'manager' && 
"border-amber-400 text-amber-600",
apps\admin\components\tenants\tabs\ticket-management-tab.tsx:
204:            in_progress: "bg-amber-500",
apps\admin\components\tenants\tabs\ticket-management-tab.tsx:
205:            pending: "bg-orange-500",
apps\admin\components\tenants\tabs\ticket-settings-tab.tsx:35
1:                                className="text-red-600"
apps\admin\components\tenants\tabs\user-management-tab.tsx:15
0:                    system_admin: <ShieldAlert 
className="mr-1 h-3 w-3 text-red-500" />,
apps\admin\components\tenants\tabs\user-management-tab.tsx:15
1:                    support_manager: <ShieldCheck 
className="mr-1 h-3 w-3 text-blue-500" />,
apps\admin\components\tenants\tabs\user-management-tab.tsx:15
2:                    support_agent: <Shield className="mr-1 
h-3 w-3 text-green-500" />,
apps\admin\components\tenants\tabs\user-management-tab.tsx:21
6:                                    
className="text-red-600"
apps\admin\components\tenants\add-team-members-modal.tsx:225:
                        <Alert variant="default" 
className="col-span-2 py-2 bg-amber-50 border-amber-200">
apps\admin\components\tenants\add-team-members-modal.tsx:226:
                            <AlertTriangle className="h-4 
w-4 text-amber-500" />
apps\admin\components\tenants\add-team-members-modal.tsx:227:
                            <AlertDescription 
className="text-xs text-amber-700">
apps\admin\components\tenants\add-team-members-modal.tsx:238:
                                    <Crown className="h-4 
w-4 text-amber-500" />
apps\admin\components\tenants\add-team-members-modal.tsx:268:
                                <Alert className="mt-2 py-2 
bg-blue-50 border-blue-200">
apps\admin\components\tenants\add-team-members-modal.tsx:269:
                                    <AlertTriangle 
className="h-4 w-4 text-blue-500" />
apps\admin\components\tenants\add-team-members-modal.tsx:270:
                                    <AlertDescription 
className="text-xs text-blue-700">
apps\admin\components\tenants\add-team-members-modal.tsx:329:
                                                            
? 'bg-amber-500' 
apps\admin\components\tenants\add-team-members-modal.tsx:331:
                                                             
   ? 'bg-amber-300' 
apps\admin\components\tenants\add-team-members-modal.tsx:333:
                                                             
       ? 'bg-blue-500' 
apps\admin\components\tenants\create-category-modal.tsx:339: 
                               <Alert className="col-span-1 
md:col-span-2 bg-blue-50 border-blue-200 dark:bg-blue-950 
dark:border-blue-800">
apps\admin\components\tenants\create-category-modal.tsx:340: 
                                   <AlertTriangle 
className="h-4 w-4 text-blue-600" />
apps\admin\components\tenants\create-category-modal.tsx:341: 
                                   <AlertTitle 
className="text-blue-800 dark:text-blue-200">قواعد 
الأتمتة</AlertTitle>
apps\admin\components\tenants\create-category-modal.tsx:342: 
                                   <AlertDescription 
className="text-blue-700 dark:text-blue-300 text-sm">
apps\admin\components\tenants\create-category-modal.tsx:385: 
                                                             
          <span className="flex items-center gap-1 text-xs 
text-amber-600">
apps\admin\components\tenants\create-category-modal.tsx:400: 
                                                           
<span className="text-green-600 font-medium">
apps\admin\components\tenants\create-category-modal.tsx:404: 
                                                           
<span className="text-amber-600 font-medium">
apps\admin\components\tenants\create-category-modal.tsx:449: 
                                                       <span 
className="text-green-600 font-medium">
apps\admin\components\tenants\create-product-category-modal.t
sx:336:                                    <FormItem 
className="flex items-center justify-between rounded-lg 
border p-3 border-amber-200 bg-amber-50/50">
apps\admin\components\tenants\create-product-category-modal.t
sx:338:                                            <Star 
className="h-4 w-4 text-amber-500" />
apps\admin\components\tenants\create-product-modal.tsx:537:  
                                              <FormItem 
className="flex items-center justify-between rounded-lg 
border p-3 border-amber-200 bg-amber-50/50">
apps\admin\components\tenants\create-product-modal.tsx:540:  
                                                          
<Star className="h-4 w-4 text-amber-500" />
apps\admin\components\tenants\create-service-modal.tsx:653:  
                                              <FormItem 
className="flex items-center justify-between rounded-lg 
border p-3 border-amber-200 bg-amber-50/50">
apps\admin\components\tenants\create-service-modal.tsx:656:  
                                                          
<Star className="h-4 w-4 text-amber-500" />
apps\admin\components\tenants\create-team-modal.tsx:187:     
               <div className="flex items-start gap-3 
rounded-lg border border-amber-200 bg-amber-50 p-4 
dark:border-amber-800 dark:bg-amber-950">
apps\admin\components\tenants\create-team-modal.tsx:188:     
                   <AlertTriangle className="h-5 w-5 
text-amber-600 flex-shrink-0 mt-0.5" />
apps\admin\components\tenants\create-team-modal.tsx:190:     
                       <p className="text-sm font-medium 
text-amber-800 dark:text-amber-200">
apps\admin\components\tenants\create-team-modal.tsx:193:     
                       <p className="text-sm text-amber-700 
dark:text-amber-300 mt-1">
apps\admin\components\tenants\create-user-modal.tsx:429:     
                                                   
<FormDescription className="text-amber-600">
apps\admin\components\tenants\create-user-modal.tsx:627:     
                                                   
<FormDescription className="text-amber-600">
apps\admin\components\tenants\edit-category-modal.tsx:421:   
                             <Alert className="col-span-1 
md:col-span-2 bg-blue-50 border-blue-200 dark:bg-blue-950 
dark:border-blue-800">
apps\admin\components\tenants\edit-category-modal.tsx:422:   
                                 <AlertTriangle 
className="h-4 w-4 text-blue-600" />
apps\admin\components\tenants\edit-category-modal.tsx:423:   
                                 <AlertTitle 
className="text-blue-800 dark:text-blue-200">قواعد 
الأتمتة</AlertTitle>
apps\admin\components\tenants\edit-category-modal.tsx:424:   
                                 <AlertDescription 
className="text-blue-700 dark:text-blue-300 text-sm">
apps\admin\components\tenants\edit-category-modal.tsx:478:   
                                                             
        <span className="flex items-center gap-1 text-xs 
text-amber-600">
apps\admin\components\tenants\edit-category-modal.tsx:493:   
                                                         
<span className="text-green-600 font-medium">
apps\admin\components\tenants\edit-category-modal.tsx:497:   
                                                         
<span className="text-amber-600 font-medium">
apps\admin\components\tenants\edit-category-modal.tsx:542:   
                                                     <span 
className="text-green-600 font-medium">
apps\admin\components\tenants\edit-product-category-modal.tsx
:337:                                    <FormItem 
className="flex items-center justify-between rounded-lg 
border p-3 border-amber-200 bg-amber-50/50">
apps\admin\components\tenants\edit-product-category-modal.tsx
:339:                                            <Star 
className="h-4 w-4 text-amber-500" />
apps\admin\components\tenants\edit-product-modal.tsx:501:    
                                            <FormItem 
className="flex items-center justify-between rounded-lg 
border p-3 border-amber-200 bg-amber-50/50">
apps\admin\components\tenants\edit-product-modal.tsx:503:    
                                                    <Star 
className="h-4 w-4 text-amber-500" />
apps\admin\components\tenants\edit-service-modal.tsx:652:    
                                            <FormItem 
className="flex items-center justify-between rounded-lg 
border p-3 border-amber-200 bg-amber-50/50">
apps\admin\components\tenants\edit-service-modal.tsx:655:    
                                                        
<Star className="h-4 w-4 text-amber-500" />
apps\admin\components\tenants\edit-team-modal.tsx:276:       
                                         className="shrink-0 
text-red-500 hover:text-red-700 hover:bg-red-50"
apps\admin\components\tenants\hierarchical-categories-view.ts
x:128:                            <Folder className="h-5 w-5 
text-blue-600 dark:text-blue-400 flex-shrink-0" />
apps\admin\components\tenants\hierarchical-categories-view.ts
x:181:                                        
className="text-red-600"
apps\admin\components\tenants\hierarchical-categories-view.ts
x:206:                                        <FolderTree 
className="h-4 w-4 text-purple-600 dark:text-purple-400 
flex-shrink-0" />
apps\admin\components\tenants\hierarchical-categories-view.ts
x:235:                                                    
<div className="flex items-center gap-1 text-xs 
text-blue-600 dark:text-blue-400">
apps\admin\components\tenants\hierarchical-categories-view.ts
x:241:                                                    
<div className="flex items-center gap-1 text-xs 
text-green-600 dark:text-green-400">
apps\admin\components\tenants\hierarchical-categories-view.ts
x:290:                                                    
className="text-red-600"
apps\admin\components\tenants\template-selector.tsx:30:  
healthcare: 'bg-red-50 text-red-700 border-red-200',
apps\admin\components\tenants\template-selector.tsx:31:  
hospitality: 'bg-amber-50 text-amber-700 border-amber-200',
apps\admin\components\tenants\template-selector.tsx:32:  
technology: 'bg-blue-50 text-blue-700 border-blue-200',
apps\admin\components\tenants\template-selector.tsx:33:  
education: 'bg-indigo-50 text-indigo-700 border-indigo-200',
apps\admin\components\tenants\template-selector.tsx:34:  
retail: 'bg-pink-50 text-pink-700 border-pink-200',
apps\admin\components\tenants\template-selector.tsx:35:  
finance: 'bg-emerald-50 text-emerald-700 border-emerald-200',
apps\admin\components\tenants\template-selector.tsx:36:  
manufacturing: 'bg-orange-50 text-orange-700 
border-orange-200',
apps\admin\components\tenants\template-selector.tsx:37:  
realestate: 'bg-cyan-50 text-cyan-700 border-cyan-200',
apps\admin\components\tenants\tenant-actions.tsx:166:        
            <DropdownMenuItem className="text-red-600" 
onClick={handleDelete} disabled={loading}>
apps\admin\components\tenants\tenant-actions.tsx:175:        
                            <DropdownMenuItem disabled 
className="opacity-50 text-red-400">
apps\admin\components\tenants\ticket-detail-view.tsx:117:    
        open: "bg-blue-500",
apps\admin\components\tenants\ticket-detail-view.tsx:118:    
        in_progress: "bg-yellow-500",
apps\admin\components\tenants\ticket-detail-view.tsx:119:    
        pending: "bg-orange-500",
apps\admin\components\tenants\ticket-detail-view.tsx:120:    
        resolved: "bg-green-500",
apps\admin\components\tenants\ticket-detail-view.tsx:179:    
                <Button variant="outline" size="icon" 
className="text-red-600">
apps\admin\components\tenants\ticket-detail-view.tsx:215:    
                                                ? 
"bg-yellow-50 border border-yellow-200"
apps\admin\components\tenants\update-member-role-modal.tsx:14
2:                                <Badge variant="default" 
className="bg-amber-500">مدير رئيسي</Badge>
apps\admin\components\tenants\update-member-role-modal.tsx:18
7:                                    <Crown className="h-4 
w-4 text-amber-500" />
apps\admin\components\tickets\escalate-ticket-modal.tsx:237: 
               <Alert variant="default" 
className="border-amber-200 bg-amber-50 
dark:border-amber-800 dark:bg-amber-950">
apps\admin\components\tickets\escalate-ticket-modal.tsx:238: 
                   <AlertTriangle className="h-4 w-4 
text-amber-600" />
apps\admin\components\tickets\escalate-ticket-modal.tsx:239: 
                   <AlertDescription 
className="text-amber-800 dark:text-amber-200">
apps\admin\components\tickets\escalate-ticket-modal.tsx:254: 
                               
escalationStatus?.remaining_escalations === 1 ? 
"border-amber-200 bg-amber-50 dark:border-amber-800 
dark:bg-amber-950" :
apps\admin\components\tickets\escalate-ticket-modal.tsx:280: 
                   <Alert variant="default" 
className="border-orange-200 bg-orange-50 
dark:border-orange-800 dark:bg-orange-950">
apps\admin\components\tickets\escalate-ticket-modal.tsx:281: 
                       <Clock className="h-4 w-4 
text-orange-600" />
apps\admin\components\tickets\escalate-ticket-modal.tsx:282: 
                       <AlertDescription 
className="text-orange-800 dark:text-orange-200">
apps\admin\components\tickets\escalate-ticket-modal.tsx:411: 
                                   className="bg-orange-600 
hover:bg-orange-700"
apps\admin\components\tickets\escalation-history.tsx:176:    
                                    "bg-orange-100 
text-orange-600 dark:bg-orange-900/30",
apps\admin\components\tickets\escalation-history.tsx:188:    
                                                    
<ArrowUpRight className="h-4 w-4 text-orange-500" />
apps\admin\components\tickets\evaluation-banner.tsx:183:     
                                           ? 
'fill-yellow-400 text-yellow-400'
apps\admin\components\tickets\pending-reason-dialog.tsx:65:  
                      <Clock className="h-5 w-5 
text-amber-500" />
apps\admin\components\tickets\pending-reason-dialog.tsx:104: 
                   <div className="bg-amber-50 
dark:bg-amber-950/20 border border-amber-200 
dark:border-amber-800 rounded-md p-3 text-sm">
apps\admin\components\tickets\pending-reason-dialog.tsx:105: 
                       <p className="text-amber-700 
dark:text-amber-300">
apps\admin\components\tickets\pending-reason-dialog.tsx:108: 
                       <ul className="list-disc list-inside 
mt-1 text-amber-600 dark:text-amber-400 text-xs">
apps\admin\components\tickets\pending-reason-dialog.tsx:128: 
                       className="bg-amber-500 
hover:bg-amber-600"
apps\admin\components\tickets\request-manager-review-button.t
sx:110:                <UserCheck className="ml-2 h-4 w-4 
text-amber-500" />
apps\admin\components\tickets\routing-preview.tsx:46:    
color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
apps\admin\components\tickets\routing-preview.tsx:131:      
<div className={cn("flex items-center gap-2 text-sm 
text-amber-600 p-3 rounded-lg bg-amber-50 
dark:bg-amber-900/20 border border-amber-200", className)}>
apps\admin\components\tickets\status-history-timeline.tsx:43:
    in_progress: { label: 'قيد المعالجة', color: 
'text-amber-500', icon: Clock },
apps\admin\components\tickets\status-history-timeline.tsx:44:
    pending: { label: 'معلقة', color: 'text-orange-500', 
icon: Clock },
apps\admin\components\tickets\status-history-timeline.tsx:148
:                                <div className="mt-2 
text-sm bg-orange-50 dark:bg-orange-950/20 p-2 rounded 
border-r-2 border-orange-500">
apps\admin\components\tickets\status-history-timeline.tsx:149
:                                    <p className="text-xs 
font-semibold text-orange-600 mb-1 flex items-center gap-1">
apps\admin\components\tickets\ticket-priority-badge.tsx:30:  
          className: "bg-orange-500 hover:bg-orange-600",
apps\admin\components\tickets\ticket-status-badge.tsx:18:    
        className: "bg-yellow-500 hover:bg-yellow-600",
apps\admin\components\tickets\ticket-status-badge.tsx:23:    
        className: "bg-orange-500 hover:bg-orange-600",
apps\admin\components\tickets\TicketAssignmentDialog.tsx:99: 
       if (usage >= 70) return 'text-amber-500'
apps\admin\components\whatsapp\whatsapp-conversation-panel.ts
x:74:            return <CheckCheck className="h-3 w-3 
text-blue-500" />
apps\admin\components\whatsapp\whatsapp-conversation-panel.ts
x:121:                    <AvatarFallback 
className="bg-green-600 text-white text-xs">
apps\admin\components\whatsapp\whatsapp-conversation-panel.ts
x:371:                            <AvatarFallback 
className="bg-green-600 text-white">
apps\admin\components\whatsapp\WhatsAppTemplatePreview.tsx:10
7:      'bg-[#dcf8c6] dark:bg-green-950/40 border-green-200 
dark:border-green-800',
apps\admin\components\whatsapp\WhatsAppTemplatePreview.tsx:11
2:        <div className="flex items-center gap-1.5 px-3 
py-1.5 bg-green-100/80 dark:bg-green-900/40 border-b 
border-green-200 dark:border-green-800">
apps\admin\components\whatsapp\WhatsAppTemplatePreview.tsx:11
3:          <FileText className="h-3 w-3 text-green-600" />
apps\admin\components\whatsapp\WhatsAppTemplatePreview.tsx:11
4:          <span className="text-[10px] font-medium 
text-green-700 dark:text-green-400">
apps\admin\components\whatsapp\WhatsAppTemplatePreview.tsx:11
7:          <span className="text-[9px] font-mono 
bg-green-200/60 dark:bg-green-800/60 text-green-800 
dark:text-green-300 px-1.5 py-0.5 rounded">
apps\admin\components\whatsapp\WhatsAppTemplatePreview.tsx:12
1:            <span className="text-[8px] text-green-600/70 
mr-auto">{language.toUpperCase()}</span>
apps\admin\components\whatsapp\WhatsAppTemplatePreview.tsx:12
4:            <span className="text-[8px] 
text-green-600/70">{category}</span>
apps\admin\components\whatsapp\WhatsAppTemplatePreview.tsx:13
4:            'font-bold text-green-900 dark:text-green-200',
apps\admin\components\whatsapp\WhatsAppTemplatePreview.tsx:14
3:          <div className="flex items-center gap-1 
text-[10px] text-green-600/80 italic">
apps\admin\components\whatsapp\WhatsAppTemplatePreview.tsx:15
2:          'whitespace-pre-wrap text-green-900 
dark:text-green-200',
apps\admin\components\whatsapp\WhatsAppTemplatePreview.tsx:16
1:            'text-green-600/70 dark:text-green-500/70 
italic',
apps\admin\components\whatsapp\WhatsAppTemplatePreview.tsx:17
1:        <div className="border-t border-green-200 
dark:border-green-800">
apps\admin\components\whatsapp\WhatsAppTemplatePreview.tsx:17
7:                'text-blue-600 dark:text-blue-400',
apps\admin\components\whatsapp\WhatsAppTemplatePreview.tsx:17
9:                i < buttons!.length - 1 && 'border-b 
border-green-200 dark:border-green-800'
apps\admin\lib\auth\use-jwt-refresh.tsx:258:    <div 
className="fixed top-4 right-4 z-50 max-w-sm bg-amber-50 
border border-amber-200 rounded-lg shadow-lg p-4">
apps\admin\lib\auth\use-jwt-refresh.tsx:261:          <svg 
className="h-5 w-5 text-amber-600" fill="currentColor" 
viewBox="0 0 20 20">
apps\admin\lib\auth\use-jwt-refresh.tsx:266:          <h3 
className="text-sm font-medium text-amber-800">
apps\admin\lib\auth\use-jwt-refresh.tsx:269:          <p 
className="mt-1 text-sm text-amber-700">
apps\admin\lib\auth\use-jwt-refresh.tsx:277:              
className="bg-amber-600 hover:bg-amber-700 text-white 
text-xs px-3 py-1 rounded disabled:opacity-50"
apps\admin\lib\types\whatsapp-template.ts:100:  APPROVED: 
'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 
dark:text-emerald-400',
apps\admin\lib\types\whatsapp-template.ts:101:  PENDING: 
'bg-amber-100 text-amber-700 dark:bg-amber-950/30 
dark:text-amber-400',
apps\admin\lib\types\whatsapp-template.ts:102:  REJECTED: 
'bg-red-100 text-red-700 dark:bg-red-950/30 
dark:text-red-400',
apps\admin\lib\types\whatsapp-template.ts:104:  IN_APPEAL: 
'bg-blue-100 text-blue-700 dark:bg-blue-950/30 
dark:text-blue-400',
apps\admin\lib\types\whatsapp-template.ts:105:  PAUSED: 
'bg-orange-100 text-orange-700 dark:bg-orange-950/30 
dark:text-orange-400',
apps\admin\lib\types\whatsapp-template.ts:106:  
LIMIT_EXCEEDED: 'bg-red-100 text-red-700 dark:bg-red-950/30 
dark:text-red-400',
apps\admin\lib\types\whatsapp-template.ts:116:  MARKETING: 
'bg-purple-100 text-purple-700 dark:bg-purple-950/30 
dark:text-purple-400',
apps\admin\lib\types\whatsapp-template.ts:117:  UTILITY: 
'bg-sky-100 text-sky-700 dark:bg-sky-950/30 
dark:text-sky-400',
apps\admin\lib\types\whatsapp-template.ts:118:  
AUTHENTICATION: 'bg-indigo-100 text-indigo-700 
dark:bg-indigo-950/30 dark:text-indigo-400',
apps\admin\lib\types\whatsapp-template.ts:122:  GREEN: 
'text-emerald-600',
apps\admin\lib\types\whatsapp-template.ts:123:  YELLOW: 
'text-amber-600',
apps\admin\lib\types\whatsapp-template.ts:124:  RED: 
'text-red-600',
apps\admin\lib\utils\ticket.ts:53:    'open': 'bg-blue-100 
text-blue-800',
apps\admin\lib\utils\ticket.ts:54:    'in_progress': 
'bg-yellow-100 text-yellow-800',
apps\admin\lib\utils\ticket.ts:55:    'pending': 
'bg-orange-100 text-orange-800',
apps\admin\lib\utils\ticket.ts:56:    'resolved': 
'bg-green-100 text-green-800',
apps\admin\node_modules\next\dist\compiled\@vercel\og\types.d
.ts:109:         * - `tw='w-full h-full bg-blue-200'`
apps\admin\__tests__\e2e\landing-page.test.ts:187:           
         const errorMessages = 
contactSection.locator('.text-red-500, [role="alert"]')


