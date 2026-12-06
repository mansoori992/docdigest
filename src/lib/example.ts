// A synthetic example brief for the landing page. Labelled as an example in the UI.
export const EXAMPLE = {
  en: {
    file: "Harbour-Logistics-RFP-2027.pdf",
    pages: 48,
    title: "RFP: Warehouse Management System for Harbour Logistics",
    overview:
      "Harbour Logistics invites proposals for a cloud warehouse management system across three Jebel Ali sites. The contract runs 3 years with an optional 2-year extension. Proposals are scored 60% technical and 40% commercial.",
    takeaways: [
      { text: "Go-live for Site A is required within 16 weeks of contract signature.", page: 7, quote: "Site A shall be operational no later than 16 weeks" },
      { text: "Vendors must host data inside the UAE.", page: 12, quote: "all customer data must be stored within the United Arab Emirates" },
      { text: "Late delivery carries a penalty of 0.5% of contract value per week, capped at 10%.", page: 31, quote: "0.5% of the Contract Value for each week of delay" },
    ],
    actions: [
      { task: "Submit clarification questions", owner: "Bidders", due: "14 January 2027", page: 4 },
      { task: "Attend the mandatory site visit", owner: "Bidders", due: "21 January 2027", page: 4 },
      { task: "Provide 3 client references in logistics", owner: "not specified", due: "With proposal", page: 19 },
    ],
    question: "What happens if we deliver late?",
    answer:
      "A penalty of 0.5% of the contract value applies for each week of delay, capped at 10% in total. After 8 weeks of delay the client may terminate.",
    cites: [31, 32],
  },
  ar: {
    file: "كراسة-شروط-هاربر-2027.pdf",
    pages: 48,
    title: "طلب عروض: نظام إدارة المستودعات لشركة هاربر للخدمات اللوجستية",
    overview:
      "تدعو هاربر للخدمات اللوجستية لتقديم عروض لنظام سحابي لإدارة المستودعات في ثلاثة مواقع بجبل علي. مدة العقد 3 سنوات مع خيار تمديد لسنتين. يُقيَّم العرض بنسبة 60% فنياً و40% مالياً.",
    takeaways: [
      { text: "يجب تشغيل الموقع (أ) خلال 16 أسبوعاً من توقيع العقد.", page: 7, quote: "Site A shall be operational no later than 16 weeks" },
      { text: "يجب استضافة البيانات داخل الدولة.", page: 12, quote: "all customer data must be stored within the United Arab Emirates" },
      { text: "غرامة التأخير 0.5% من قيمة العقد أسبوعياً بحد أقصى 10%.", page: 31, quote: "0.5% of the Contract Value for each week of delay" },
    ],
    actions: [
      { task: "تقديم أسئلة الاستيضاح", owner: "المتقدمون", due: "14 يناير 2027", page: 4 },
      { task: "حضور زيارة الموقع الإلزامية", owner: "المتقدمون", due: "21 يناير 2027", page: 4 },
      { task: "تقديم 3 مراجع لعملاء في الخدمات اللوجستية", owner: "غير محدد", due: "مع العرض", page: 19 },
    ],
    question: "ماذا يحدث إذا تأخرنا في التسليم؟",
    answer: "تُطبق غرامة 0.5% من قيمة العقد عن كل أسبوع تأخير، بحد أقصى 10%. وبعد 8 أسابيع من التأخير يحق للعميل إنهاء العقد.",
    cites: [31, 32],
  },
};
