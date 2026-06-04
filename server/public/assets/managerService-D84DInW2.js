import{a}from"./index-BWstXRpe.js";const r=async(e,t,s,n)=>{const o=new URLSearchParams;return e&&o.append("startDate",e),t&&o.append("endDate",t),s&&s!=="all"&&o.append("collectorId",s),n&&n!=="all"&&o.append("city",n),(await a.get(`/manager/dashboard-stats?${o.toString()}`)).data},c=async()=>(await a.get("/manager/team-status")).data,i=async(e={})=>(await a.get("/manager/schedules",{params:e})).data,p=async(e,t)=>(await a.post("/manager/schedules/approve",{taskIds:e,action:t})).data,u=async e=>(await a.post("/manager/schedules/save-draft",{tasks:e})).data,g=async e=>(await a.post("/manager/tasks",e)).data,d=async e=>(await a.get("/manager/performance",{params:e})).data,m=async()=>(await a.get("/manager/high-risk-customers")).data,l=async(e,t)=>(await a.post(`/manager/customers/${e}/action`,t)).data,y=async()=>(await a.get("/manager/high-risk-summary")).data,w=async e=>(await a.get("/manager/customers/search",{params:{q:e}})).data,b=async(e=7,t,s)=>{const n={days:e};return t&&t!=="all"&&(n.collectorId=t),s&&s!=="all"&&(n.city=s),(await a.get("/manager/dashboard/trends",{params:n})).data},k=async(e,t)=>{const s={};return e&&(s.collectorId=e),t&&(s.status=t),(await a.get("/manager/schedules/summary",{params:s})).data},S=async e=>(await a.get("/manager/reports/visits-summary",{params:e})).data,h=async e=>(await a.get("/manager/reports/successful-collections",{params:e})).data,D=async e=>(await a.get("/manager/reports/collection-values",{params:e})).data,v=async e=>(await a.get("/manager/reports/customer-onboarding",{params:e})).data,$=async e=>(await a.post("/manager/schedules/reset",e)).data,T=async e=>{const t=new URLSearchParams(e).toString();return(await a.get(`/manager/reports/reconciliations?${t}`)).data},C=async e=>{const t=new URLSearchParams(e).toString();return(await a.get(`/manager/reports/non-reconciling-balances?${t}`)).data},R=async e=>{const t=new URLSearchParams(e).toString();return(await a.get(`/manager/reports/visits-with-subtasks?${t}`)).data},I=async e=>{const t={};return e.collectorId&&e.collectorId!=="all"&&(t.collectorId=e.collectorId),e.date&&(t.date=e.date),e.startDate&&(t.startDate=e.startDate),e.endDate&&(t.endDate=e.endDate),e.outcomeFilter&&e.outcomeFilter!=="all"&&(t.outcomeFilter=e.outcomeFilter),(await a.get("/manager/audit/visits",{params:t})).data},f=async(e,t)=>(await a.post(`/manager/audit/visits/${e}/feedback`,t)).data,L=async e=>(await a.get(`/manager/audit/visits/${e}/refresh-media`)).data,V=async(e,t)=>(await a.put(`/manager/tasks/${e}`,t)).data,A=async e=>(await a.delete(`/manager/tasks/${e}`)).data,F=async e=>(await a.post("/manager/schedules/publish",e)).data,N=async e=>(await a.get(`/manager/customers/${e}/context`)).data,P=async(e,t)=>(await a.post("/manager/schedules/optimize-route",{taskIds:e,date:t})).data,q=async e=>(await a.post("/manager/schedules/auto-fill",e)).data,M=async e=>(await a.get("/manager/ai-queue",{params:e})).data,O=async()=>(await a.get("/manager/filters/cities")).data,W=async()=>(await a.get("/manager/filters/cities-unassigned")).data,U=async(e,t)=>(await a.put(`/manager/customers/${e}/gps`,t)).data,x=async(e,t)=>(await a.post(`/manager/visits/${e}/flag-review`,t)).data,B=async(e,t)=>(await a.post(`/manager/visits/${e}/feedback`,t)).data,E=async(e,t)=>(await a.post(`/manager/visits/${e}/flag-sales`,t)).data,j=async(e,t)=>(await a.post(`/manager/visits/${e}/flag-legal`,t)).data,z=async e=>{const t={};return e.feedbackType&&e.feedbackType!=="all"&&(t.feedbackType=e.feedbackType),e.status&&e.status!=="all"&&(t.status=e.status),e.collectorId&&e.collectorId!=="all"&&(t.collectorId=e.collectorId),e.startDate&&(t.startDate=e.startDate),e.endDate&&(t.endDate=e.endDate),(await a.get("/manager/flagged-reviews",{params:t})).data},H=async(e,t)=>(await a.put(`/manager/flagged-reviews/${e}/status`,t)).data,G=async(e={})=>{const t={};return e.subtaskType&&e.subtaskType!=="all"&&(t.subtaskType=e.subtaskType),e.status&&e.status!=="all"&&(t.status=e.status),e.priority&&e.priority!=="all"&&(t.priority=e.priority),e.collectorId&&e.collectorId!=="all"&&(t.collectorId=e.collectorId),e.startDate&&(t.startDate=e.startDate),e.endDate&&(t.endDate=e.endDate),(await a.get("/manager/visit-subtasks",{params:t})).data},Q=async e=>(await a.post("/manager/visit-subtasks",e)).data,J=async(e,t)=>(await a.put(`/manager/visit-subtasks/${e}`,t)).data,K=async e=>(await a.delete(`/manager/visit-subtasks/${e}`)).data,X=async(e,t)=>(await a.put(`/manager/visit-subtasks/${e}/status`,t)).data,Y=async(e,t)=>(await a.put(`/manager/visit-subtasks/${e}/assign`,{collectorId:t})).data,Z=async(e,t)=>(await a.put("/manager/visit-subtasks/bulk-assign",{subtaskIds:e,collectorId:t})).data,_=async e=>(await a.get(`/manager/visit-subtasks/visit/${e}`)).data,ee=async(e={})=>{const t={};return e.collectorId&&e.collectorId!=="all"&&(t.collectorId=e.collectorId),e.startDate&&(t.startDate=e.startDate),e.endDate&&(t.endDate=e.endDate),e.hasSubtasks&&(t.hasSubtasks="true"),(await a.get("/manager/visits-with-subtasks",{params:t})).data},te=e=>{var o;const{customer:t,visitLog:s,comment:n}=e;return`Subject: Sales Opportunity - ${t.name}

Dear Sales Team,

A potential sales opportunity has been identified during a recent field visit:

Customer Details:
- Name: ${t.name}
- Current Outstanding Debt: $${((o=t.totalDebt)==null?void 0:o.toLocaleString())||"0"}
- Location: ${t.city||"N/A"}

Visit Information:
- Visit Date: ${new Date(s.logTimestamp).toLocaleDateString()}
- Outcome: ${s.outcomeStatus}
- Collector Notes: ${s.visitNotes||"N/A"}

Manager Notes:
${n}

Please follow up with this customer to explore potential sales opportunities.

Best regards,
Management Team`},ae=e=>{var o;const{customer:t,visitLog:s,comment:n}=e;return`Subject: Legal Escalation Required - ${t.name}

Dear Legal Team,

A customer account requires legal attention based on recent field activity:

Customer Details:
- Name: ${t.name}
- Total Outstanding Debt: $${((o=t.totalDebt)==null?void 0:o.toLocaleString())||"0"}
- Location: ${t.city||"N/A"}

Visit Information:
- Visit Date: ${new Date(s.logTimestamp).toLocaleDateString()}
- Outcome: ${s.outcomeStatus}
- Collection Attempts: Multiple visits with no resolution

Escalation Reason:
${n}

Please review this account for potential legal action.

Best regards,
Management Team`},se=async e=>(await a.get("/manager/weekly-capacity",{params:{collectorId:e}})).data,ne=async(e,t)=>(await a.put("/manager/weekly-capacity",{collectorId:e,weekDays:t})).data,oe=async e=>(await a.get("/manager/collector-cities",{params:{collectorId:e}})).data,ie={getDashboardStats:r,getTeamStatus:c,getSchedules:i,approveSchedules:p,saveDraft:u,createManualTask:g,updateTask:V,deleteTask:A,publishWeekSchedules:F,optimizeRouteForDay:P,autoFillSchedule:q,resetWeekSchedule:$,getAIQueue:M,getCustomerContext360:N,getTeamPerformance:d,getHighRiskCustomers:m,updateCustomerAction:l,getHighRiskSummary:y,searchCustomers:w,getCollectionTrends:b,getScheduleSummary:k,getVisitsSummaryReport:S,getSuccessfulCollectionsReport:h,getCollectionValuesReport:D,getCustomerOnboardingReport:v,getReconciliationsReport:T,getNonReconcilingBalancesReport:C,getVisitsWithSubtasksReport:R,getAuditVisits:I,submitVisitAuditFeedback:f,refreshVisitMedia:L,updateCustomerGPS:U,flagVisitForReview:x,addVisitFeedback:B,flagCustomerToSales:E,flagCustomerToLegal:j,getActiveCities:O,getUnassignedCities:W,getFlaggedReviews:z,updateFlaggedReviewStatus:H,getVisitSubtasks:G,createSubtask:Q,updateSubtask:J,deleteSubtask:K,updateSubtaskStatus:X,assignSubtaskCollector:Y,bulkAssignSubtasks:Z,getSubtasksByVisit:_,getVisitsWithSubtasks:ee,generateSalesEmailTemplate:te,generateLegalEmailTemplate:ae,getWeeklyCapacity:se,updateWeeklyCapacity:ne,getCollectorCities:oe};export{ie as m};
