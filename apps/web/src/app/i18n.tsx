import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { urdu } from "./i18n-ur";

export type Lang = "ar" | "en" | "ur";

/** The languages the app speaks, each named in itself (Hamed, 10 Dec 2026: Arabic, English, Urdu). */
export const LANGS: { lang: Lang; label: string; rtl: boolean }[] = [
  { lang: "ar", label: "العربية", rtl: true },
  { lang: "en", label: "English", rtl: false },
  { lang: "ur", label: "اردو", rtl: true },
];
const isLang = (value: string | null): value is Lang => LANGS.some((l) => l.lang === value);

// Words follow GLOSSARY.md. Arabic and English here; Urdu in i18n-ur.ts.
const strings = {
  appName: ["أوكتن | تشغيل الوقود", "OKTEN | Fuel operations"],
  tagline: [
    "طلبات الوقود، حجز أرامكو، مهام النقل، استلام المحطات وإغلاق الورديات في مكان واحد.",
    "Fuel requests, Aramco bookings, carrier jobs, station receipts and shift close in one place.",
  ],
  signIn: ["تسجيل الدخول", "Sign in"],
  signOut: ["خروج", "Sign out"],
  userCode: ["رمز المستخدم", "User code"],
  password: ["كلمة المرور", "Password"],
  wrongSignIn: ["الرمز أو كلمة المرور غير صحيحة", "Wrong code or password"],
  demoBanner: [
    "نسخة تجريبية: البيانات داخل المتصفح ولا تُحفظ. كلمة المرور لكل الحسابات: okten-demo",
    "Demo: data lives in this browser and is not saved. Password for every account: okten-demo",
  ],
  demoAccounts: ["حسابات تجريبية", "Demo accounts"],
  language: ["اللغة", "Language"],
  railSub: ["تشغيل الوقود", "Fuel operations"],
  menu: ["القائمة", "Menu"],
  room: ["مساحة فارغة", "Room"],
  loadLess: ["حمولة أقل", "One load fewer"],
  loadMore: ["حمولة أخرى", "One more load"],
  loading: ["جارٍ التحميل…", "Loading…"],
  save: ["حفظ", "Save"],
  send: ["إرسال", "Send"],
  cancel: ["إلغاء", "Cancel"],
  back: ["رجوع", "Back"],
  done: ["تم", "Done"],
  refused: ["تعذّر التنفيذ", "Could not do that"],
  litres: ["لتر", "L"],
  sar: ["ر.س", "SAR"],
  // Roles
  management: ["الإدارة", "Management"],
  movement_supervisor: ["مشرف الحركة", "Movement supervisor"],
  station_supervisor: ["مشرف المحطة", "Station supervisor"],
  dispatcher: ["منسق شركة النقل", "Dispatcher"],
  // Tabs
  tabStation: ["المخزون والطلبات", "Stock and requests"],
  tabShift: ["إغلاق الوردية", "Shift close"],
  tabRequests: ["طلبات الوقود", "Fuel requests"],
  tabJobs: ["مهام النقل", "Carrier jobs"],
  // Requests
  fuelRequest: ["طلب وقود", "Fuel request"],
  newRequest: ["طلب وقود جديد", "New fuel request"],
  product: ["المنتج", "Product"],
  litresPerLoad: ["الكمية لكل حمولة", "Litres per load"],
  loads: ["عدد الحمولات", "Loads"],
  currentBalance: ["الرصيد الحالي", "Current balance"],
  neededBy: ["مطلوب قبل", "Needed by"],
  notes: ["ملاحظات", "Notes"],
  raise: ["إرسال الطلب", "Send request"],
  noRequests: ["لا توجد طلبات", "No requests"],
  needsYou: ["بانتظارك", "Waiting for you"],
  inProgress: ["قيد التنفيذ", "In progress"],
  finished: ["منتهية", "Finished"],
  requestedLitres: ["الكمية المطلوبة", "Requested litres"],
  bookedLitres: ["الكمية المحجوزة", "Booked litres"],
  loadedLitres: ["الكمية المحمّلة", "Loaded litres"],
  deliveredLitres: ["الكمية المسلّمة", "Delivered litres"],
  receivedLitres: ["الكمية المستلمة", "Received litres"],
  deliveryVariance: ["فرق التسليم", "Delivery variance"],
  deliveryStation: ["محطة التسليم", "Delivery station"],
  carrier: ["شركة النقل", "Carrier"],
  driver: ["السائق", "Driver"],
  plate: ["رقم اللوحة", "Plate"],
  mobile: ["الجوال", "Mobile"],
  bookingNo: ["رقم حجز أرامكو", "Aramco booking no."],
  radNo: ["رقم الرد", "Rad no."],
  dueAt: ["موعد التسليم المستحق", "Due time"],
  reason: ["السبب", "Reason"],
  // Actions
  Take: ["استلام الطلب", "Take"],
  Approve: ["اعتماد", "Approve"],
  Reject: ["رفض", "Reject"],
  Cancel: ["إلغاء الطلب", "Cancel request"],
  Book: ["حجز أرامكو وتعيين شركة النقل", "Book Aramco and assign carrier"],
  SwapCarrier: ["تغيير شركة النقل", "Swap carrier"],
  CarrierAccept: ["قبول المهمة", "Accept job"],
  CarrierReject: ["رفض المهمة", "Reject job"],
  Rebook: ["إعادة الحجز", "Rebook"],
  ConfirmReceipt: ["تأكيد الاستلام", "Confirm receipt"],
  CloseVariance: ["إغلاق فرق التسليم", "Close variance"],
  IssueJobLink: ["إرسال رابط المهمة للسائق", "Send job link to driver"],
  RecordLoaded: ["تسجيل التحميل", "Record loading"],
  CheckQr: ["تأكيد رمز المحطة", "Check station QR"],
  SkipQr: ["تجاوز الرمز", "Skip QR"],
  RecordDelivered: ["تسجيل التسليم", "Record delivery"],
  RecordNotDelivered: ["لم يُسلَّم", "Not delivered"],
  reviewNote: ["ملاحظة المراجعة", "Review note"],
  linkReady: ["رابط المهمة جاهز. أرسله للسائق:", "Job link ready. Send it to the driver:"],
  shareWhatsApp: ["مشاركة عبر واتساب", "Share on WhatsApp"],
  copy: ["نسخ", "Copy"],
  // Statuses
  new: ["جديد", "New"],
  taken: ["قيد المراجعة", "Taken"],
  approved: ["معتمد", "Approved"],
  rejected: ["مرفوض", "Rejected"],
  assigned: ["بانتظار شركة النقل", "Assigned"],
  accepted: ["مقبول", "Accepted"],
  in_transit: ["في الطريق", "In transit"],
  delivered: ["بانتظار تأكيد المحطة", "Delivered"],
  not_delivered: ["لم يُسلَّم", "Not delivered"],
  completed: ["مكتمل", "Completed"],
  variance: ["فرق تسليم", "Variance"],
  cancelled: ["ملغى", "Cancelled"],
  // Not delivered reasons
  station_closed: ["المحطة مغلقة", "Station closed"],
  no_tank_capacity: ["لا توجد سعة في الخزان", "No tank capacity"],
  truck_breakdown: ["عطل الشاحنة", "Truck breakdown"],
  aramco_loading_delay: ["تأخير التحميل في أرامكو", "Aramco loading delay"],
  station_refused: ["رفض المحطة", "Station refused"],
  other: ["أخرى", "Other"],
  // Stock and receipt
  stock: ["المخزون", "Stock"],
  tank: ["الخزان", "Tank"],
  capacity: ["السعة", "Capacity"],
  dipBefore: ["القياس قبل التفريغ", "Dip before unloading"],
  dipAfter: ["القياس بعد التفريغ", "Dip after unloading"],
  // Shift close
  shift: ["الوردية", "Shift"],
  morning: ["الصباحية", "Morning"],
  night: ["المسائية", "Night"],
  businessDay: ["يوم العمل", "Business day"],
  attendants: ["عمال الوردية (افصل بفاصلة)", "Attendants (comma separated)"],
  nozzle: ["المسدس", "Nozzle"],
  pump: ["طلمبة", "Pump"],
  previousReading: ["القراءة السابقة", "Previous reading"],
  currentReading: ["القراءة الحالية", "Current reading"],
  photo: ["صورة العداد", "Meter photo"],
  dispensed: ["المصروف", "Dispensed"],
  dip: ["قياس الخزان", "Dip"],
  opening: ["الافتتاحي", "Opening"],
  received: ["المستلم", "Received"],
  book: ["الدفتري", "Book"],
  stockVariance: ["فرق المخزون", "Stock variance"],
  takings: ["المتحصلات", "Takings"],
  nozzleSales: ["مبيعات المسدسات", "Nozzle sales"],
  cashGap: ["فرق النقدية", "Cash gap"],
  vat: ["ضريبة القيمة المضافة", "VAT"],
  saveDraft: ["حفظ المسودة", "Save draft"],
  closeShift: ["إغلاق الوردية", "Close shift"],
  draftSaved: ["تم حفظ المسودة", "Draft saved"],
  shiftClosed: ["تم إغلاق الوردية", "Shift closed"],
  blockers: ["قبل الإغلاق", "Before closing"],
  unusual: ["قراءة غير معتادة", "Unusual reading"],
  // Blocker codes
  missing_reading: ["قراءة ناقصة", "Missing reading"],
  invalid_reading: ["قراءة غير صحيحة", "Invalid reading"],
  missing_photo: ["صورة العداد ناقصة", "Missing meter photo"],
  reading_below_previous: ["القراءة أقل من السابقة", "Reading below previous"],
  missing_dip: ["قياس ناقص", "Missing dip"],
  invalid_dip: ["قياس غير صحيح", "Invalid dip"],
  dip_above_capacity: ["القياس أكبر من سعة الخزان", "Dip above tank capacity"],
  no_price: ["لا يوجد سعر", "No price"],
  invalid_takings: ["متحصلات غير صحيحة", "Invalid takings"],
  already_closed: ["الوردية مغلقة", "Shift already closed"],
  capacityWarning: ["تنبيه السعة", "Capacity warning"],
  inStock: ["في المخزون", "in stock"],
  overCapacity: ["فوق سعة الخزانات", "over tank capacity"],
  loadsTogetherWarning: [
    "الحمولات معًا أكبر من المساحة الفارغة؛ قد تُرد شاحنة إذا وصلت قبل البيع",
    "All loads together exceed free space; a truck may be turned away if it arrives before enough is sold",
  ],
  // Refusal codes from the gateway
  over_capacity: [
    "الكمية أكبر من المساحة الفارغة في خزانات المنتج",
    "More than the free space in the product's tanks",
  ],
  no_tank_for_product: [
    "لا يوجد خزان لهذا المنتج في المحطة",
    "The station has no tank for this product",
  ],
  not_permitted: ["غير مسموح لك بهذه الخطوة", "You may not do this"],
  invalid_input: ["بيانات غير مكتملة أو غير صحيحة", "Missing or wrong details"],
  invalid_payload: ["بيانات غير مكتملة أو غير صحيحة", "Missing or wrong details"],
  not_allowed_in_status: [
    "لا يمكن في حالة الطلب الحالية",
    "Not possible in the request's current status",
  ],
  wrong_station: ["رمز محطة مختلفة", "This is another station's code"],
  not_found: ["غير موجود", "Not found"],
  conflict: ["غيّر شخص آخر هذا للتو، أعد المحاولة", "Someone else just changed this; try again"],
  unauthenticated: ["سجّل الدخول مرة أخرى", "Sign in again"],
  shift_blocked: ["الوردية غير مكتملة", "The shift is not complete"],
  previous_shift_open: ["أغلق الوردية السابقة أولًا", "Close the shift before this one first"],
  shift_not_ended: [
    "تُغلق الوردية قبل نهايتها بـ30 دقيقة كحد أقصى",
    "A shift closes from 30 minutes before its end",
  ],
  closesFrom: ["يمكن الإغلاق من", "Can close from"],
  shift_not_started: ["لم تبدأ هذه الوردية بعد", "This shift has not started yet"],
  // Job link
  jobLink: ["رابط المهمة", "Job link"],
  linkInvalid: [
    "الرابط غير صالح أو انتهت المهمة. اطلب رابطًا جديدًا من منسق شركة النقل.",
    "This link is not valid or the job has ended. Ask your dispatcher for a new link.",
  ],
  stationQr: ["رمز المحطة", "Station QR code"],
  deliveryNote: ["صورة سند التسليم", "Delivery note photo"],
  jobFinished: ["تم تسجيل التسليم. شكرًا.", "Delivery recorded. Thank you."],
  // Settings and go-live
  name: ["الاسم", "Name"],
  tabSettings: ["الإعدادات", "Settings"],
  setStations: ["المحطات", "Stations"],
  setTanks: ["الخزانات والمسدسات", "Tanks and nozzles"],
  setProducts: ["المنتجات والأسعار", "Products and prices"],
  setCarriers: ["شركات النقل", "Carriers"],
  setPayments: ["طرق الدفع", "Payment methods"],
  setRegions: ["المناطق ومسؤولوها", "Regions and owners"],
  setUsers: ["المستخدمون", "Users"],
  regions: ["المناطق", "Regions"],
  terminals: ["معامل أرامكو", "Aramco terminals"],
  tanks: ["الخزانات", "Tanks"],
  nozzles: ["المسدسات", "Nozzles"],
  products: ["المنتجات", "Products"],
  prices: ["الأسعار", "Prices"],
  regionOwners: ["مسؤولو المناطق", "Region owners"],
  code: ["الرمز", "Code"],
  nameAr: ["الاسم بالعربية", "Arabic name"],
  nameEn: ["الاسم بالإنجليزية", "English name"],
  active: ["نشط", "Active"],
  inactive: ["موقوف", "Inactive"],
  region: ["المنطقة", "Region"],
  terminal: ["معمل أرامكو", "Aramco terminal"],
  station: ["المحطة", "Station"],
  city: ["المدينة", "City"],
  morningStart: ["بداية الوردية الصباحية", "Morning shift starts"],
  nightStart: ["بداية الوردية المسائية", "Night shift starts"],
  defaultLoad: ["الحمولة الافتراضية (لتر)", "Default load (L)"],
  pricePerLitre: ["سعر اللتر شامل الضريبة (ر.س)", "Price per litre incl. VAT (SAR)"],
  validFrom: ["ساري من", "In force from"],
  currentPrice: ["السعر الحالي", "Current price"],
  capacityL: ["السعة (لتر)", "Capacity (L)"],
  pumpNo: ["رقم الطلمبة", "Pump no."],
  nozzleNo: ["رقم المسدس", "Nozzle no."],
  serialNo: ["الرقم التسلسلي", "Serial no."],
  sort: ["الترتيب", "Order"],
  owner: ["المسؤول", "Owner"],
  fromDate: ["من تاريخ", "From"],
  toDate: ["إلى تاريخ", "To"],
  isCover: ["تغطية مؤقتة", "Temporary cover"],
  fullName: ["الاسم الكامل", "Full name"],
  role: ["الدور", "Role"],
  canChangeStation: ["يمكنه تغيير محطة التسليم", "May change delivery station"],
  add: ["إضافة", "Add"],
  edit: ["تعديل", "Edit"],
  saved: ["تم الحفظ", "Saved"],
  saveFailed: ["تعذّر الحفظ", "Could not save"],
  choose: ["اختر…", "Choose…"],
  newUser: ["مستخدم جديد", "New user"],
  createUser: ["إنشاء الحساب", "Create account"],
  resetPassword: ["تعيين كلمة مرور جديدة", "Set new password"],
  newPassword: ["كلمة المرور (8 أحرف على الأقل)", "Password (at least 8 characters)"],
  userCreated: [
    "تم إنشاء الحساب. يدخل المستخدم برمزه وكلمة المرور هذه.",
    "Account created. The user signs in with their code and this password.",
  ],
  passwordSet: ["تم تعيين كلمة المرور", "Password set"],
  code_taken: ["الرمز مستخدم لمستخدم آخر", "Another user has this code"],
  station_required: ["اختر محطة لمشرف المحطة", "Choose a station for a station supervisor"],
  carrier_required: ["اختر شركة نقل للمنسق", "Choose a carrier for a dispatcher"],
  setupOrder: [
    "رتّب الإعداد هكذا: المناطق ومعامل أرامكو، ثم المنتجات والأسعار، ثم المحطات، ثم الخزانات والمسدسات، ثم طرق الدفع وشركات النقل والمستخدمون، ثم بدء تشغيل كل محطة.",
    "Set up in this order: regions and terminals, products and prices, stations, tanks and nozzles, payment methods, carriers and users, then go live at each station.",
  ],
  goLive: ["بدء التشغيل", "Go live"],
  goLiveIntro: [
    "أدخل قراءات العدادات وقياسات الخزانات الافتتاحية مرة واحدة قبل أول وردية.",
    "Enter the opening meter readings and tank dips once, before the first shift.",
  ],
  liveSince: ["تعمل منذ", "Live since"],
  notLive: ["لم تبدأ التشغيل", "Not live yet"],
  openingReading: ["القراءة الافتتاحية", "Opening reading"],
  openingDip: ["القياس الافتتاحي", "Opening dip"],
  needsGoLive: [
    "هذه المحطة لم تبدأ التشغيل بعد. أدخل الأرقام الافتتاحية أولًا.",
    "This station is not live yet. Enter its opening figures first.",
  ],
  noNozzles: [
    "أضف خزانات ومسدسات لهذه المحطة أولًا.",
    "Add tanks and nozzles to this station first.",
  ],
  go_live_blocked: [
    "بعض الأرقام الافتتاحية ناقصة أو غير صحيحة",
    "Some opening figures are missing or wrong",
  ],
  already_live: ["بدأت هذه المحطة التشغيل من قبل", "This station is already live"],
  not_live: [
    "هذه المحطة لم تبدأ التشغيل بعد. أدخل الأرقام الافتتاحية أولًا.",
    "This station is not live yet. Enter its opening figures first.",
  ],
  createForStation: ["طلب لمحطة", "Create for station"],
  externalDelivery: ["تسليم لعميل خارجي", "External delivery"],
  customerName: ["اسم العميل", "Customer name"],
  notifications: ["التنبيهات", "Notifications"],
  noNotifications: ["لا توجد تنبيهات", "No notifications"],
  n_request_raised: [
    "طلب وقود جديد من محطة في منطقتك",
    "New fuel request from a station in your region",
  ],
  n_request_created_for_station: [
    "أُنشئ طلب وقود لمحطتك",
    "A fuel request was created for your station",
  ],
  n_request_rejected: ["رُفض طلب وقود لمحطتك", "A fuel request for your station was rejected"],
  n_request_cancelled: ["أُلغي طلب وقود لمحطتك", "A fuel request for your station was cancelled"],
  n_job_assigned: ["مهمة نقل جديدة لشركتك", "A new carrier job for your company"],
  n_carrier_rejected: ["رفضت شركة النقل المهمة", "The carrier rejected the job"],
  n_delivery_waiting_receipt: [
    "وصلت شحنة وتنتظر تأكيد الاستلام",
    "A delivery arrived and waits for receipt",
  ],
  n_not_delivered: ["لم تُسلَّم شحنة", "A delivery was not made"],
  n_delivery_variance: ["فرق تسليم فوق الحد", "A delivery variance above the limit"],
  n_cash_gap: ["فرق نقدية في وردية مغلقة", "A cash gap in a closed shift"],
  n_tank_variance: ["فرق مخزون في وردية مغلقة", "A stock variance in a closed shift"],
  n_correction_requested: ["طلبت محطة تصحيح وردية", "A station asked for a shift correction"],
  n_shift_corrected: ["صُحّحت وردية لمحطتك", "A shift of your station was corrected"],
  tabShifts: ["الورديات المغلقة", "Closed shifts"],
  correct: ["تصحيح", "Correct"],
  correctionRequests: ["طلبات التصحيح", "Correction requests"],
  open: ["فتح", "Open"],
  dayLocked: ["اليوم مقفل", "Day locked"],
  dayOpen: ["اليوم مفتوح للتصحيح", "Day open for corrections"],
  lockDayStation: ["قفل اليوم لهذه المحطة", "Lock this day for this station"],
  lockDayAll: ["قفل اليوم لكل المحطات", "Lock this day for all stations"],
  noClosedShifts: ["لا توجد ورديات مغلقة في هذا اليوم", "No closed shifts on this day"],
  attendantsLabel: ["عمال الوردية", "Attendants"],
  newValue: ["القيمة الصحيحة", "Correct value"],
  requestCorrection: [
    "اطلب تصحيحًا من الإدارة (اكتب ما الخطأ)",
    "Ask Management for a correction (say what is wrong)",
  ],
  correctionRequested: ["أُرسل طلب التصحيح للإدارة", "Correction request sent to Management"],
  day_locked: ["هذا اليوم مقفل", "This day is locked"],
  tabReports: ["التقارير", "Reports"],
  tabDashboard: ["لوحة المتابعة", "Dashboard"],
  dailySheet: ["كشف اليوم", "Daily sheet"],
  rangeReport: ["تقرير فترة", "Period report"],
  print: ["طباعة", "Print"],
  allStations: ["كل المحطات", "All stations"],
  total: ["الإجمالي", "Total"],
  shiftsCount: ["الورديات", "Shifts"],
  exportExcel: ["تصدير Excel", "Export to Excel"],
  dayTotals: ["إجمالي اليوم", "Day totals"],
  noData: ["لا توجد بيانات في هذه الفترة", "No closed shifts in this period"],
  requestsByStatus: ["الطلبات حسب الحالة", "Requests by status"],
  yesterday: ["أمس", "Yesterday"],
  stockByStation: ["المخزون في المحطات", "Stock at stations"],
  openRequests: ["طلبات مفتوحة", "Open requests"],
  lowStock: ["مخزون منخفض", "Low stock"],
  litresSold: ["اللترات المباعة", "Litres sold"],
  // Release 2: driver accounts
  tabDrivers: ["السائقون", "Drivers"],
  tabMyJobs: ["مهامي", "My jobs"],
  addDriver: ["إضافة سائق", "Add driver"],
  driverCodeHint: [
    "يُقترح رقم جوال السائق رمزًا للدخول لأنه يحفظه.",
    "The driver's mobile number is suggested as the sign-in code, since they know it by heart.",
  ],
  typedDriver: [
    "سائق بلا حساب (اكتب الاسم والجوال)",
    "Driver without an account (type name and mobile)",
  ],
  AssignDriver: ["تغيير السائق", "Change driver"],
  RetireDriver: ["إيقاف السائق", "Retire driver"],
  ResetDriverPassword: ["تغيير كلمة المرور", "Reset password"],
  retired: ["موقوف", "Retired"],
  noOpenJobs: ["لا توجد مهام مفتوحة", "No open jobs"],
  driver_unavailable: [
    "اختر سائقًا نشطًا من شركة النقل نفسها",
    "Pick an active driver of this job's carrier",
  ],
  driver_has_open_job: [
    "لدى السائق مهمة مفتوحة؛ أعطها لسائق آخر أولًا",
    "This driver has an open job; give it to another driver first",
  ],
  n_job_given_to_driver: ["مهمة نقل جديدة لك", "A carrier job was given to you"],
  // Release 2: offline phone app (ADR 0013)
  noSignal: ["لا توجد شبكة", "No signal"],
  waitingToSend: ["بانتظار الإرسال", "Waiting to send"],
  waiting: ["بانتظار الإرسال", "Waiting to send"],
  refusedOnSend: ["رُفض عند الإرسال", "Refused when sent"],
  sendNow: ["أرسل الآن", "Send now"],
  dismiss: ["إخفاء", "Dismiss"],
  simulateNoSignal: ["تجربة بلا شبكة", "Pretend there is no signal"],
  savedOnPhone: [
    "حُفظ على الجوال وسيُرسل عند عودة الشبكة",
    "Saved on this phone; it will be sent when the signal is back",
  ],
  needs_signal: ["هذه الخطوة تحتاج إلى شبكة", "This step needs a signal"],
  shiftClosedWaiting: [
    "أُغلقت الوردية على هذا الجوال وستُرسل عند عودة الشبكة. تفتح الوردية التالية بعد الإرسال.",
    "Shift closed on this phone; it will be sent when the signal is back. The next shift opens once it is sent.",
  ],
  signOutUnsent: [
    "لديك خطوات لم تُرسل بعد. ستبقى على هذا الجوال وتُرسل عند دخولك مرة أخرى. هل تريد الخروج؟",
    "You have steps not sent yet. They stay on this phone and are sent when you sign in again. Sign out?",
  ],
} as const satisfies Record<string, readonly [string, string]>;

export type StringKey = keyof typeof strings;

const LangContext = createContext<{ lang: Lang; setLang: (lang: Lang) => void }>({
  lang: "ar",
  setLang: () => undefined,
});

function remembered(): string | null {
  try {
    return localStorage.getItem("okten.lang");
  } catch {
    return null;
  }
}

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = remembered();
    const first = isLang(saved) ? saved : "ar";
    document.documentElement.lang = first;
    return first;
  });
  // The page's lang is set before the re-render, so dates formatted during it follow the choice.
  const setLang = (next: Lang) => {
    document.documentElement.lang = next;
    setLangState(next);
  };
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = LANGS.find((l) => l.lang === lang)?.rtl ? "rtl" : "ltr";
    try {
      localStorage.setItem("okten.lang", lang);
    } catch {
      // Storage can be blocked (private mode, sandboxed frames); the language just isn't remembered.
    }
  }, [lang]);
  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}

/** Translate a key; unknown keys (such as a server refusal code) come back as they are. */
export function useT() {
  const { lang } = useLang();
  return (key: string) => {
    const pair = (strings as Record<string, readonly [string, string]>)[key];
    if (!pair) return key;
    if (lang === "ur") return urdu[key as StringKey];
    return pair[lang === "ar" ? 0 : 1];
  };
}

/** Numbers stay Western digits in both languages, as on the prototype and the meters. */
export const fmtLitres = (n: number) => n.toLocaleString("en-US");
export const fmtSar = (halalas: number) =>
  (halalas / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Dates in the reader's language, with Western digits and the Gregorian calendar. */
const LOCALE: Record<Lang, string> = {
  ar: "ar-SA-u-nu-latn-ca-gregory",
  en: "en-GB",
  ur: "ur-PK-u-nu-latn",
};
export const fmtTime = (at: Date) =>
  at.toLocaleString(
    LOCALE[isLang(document.documentElement.lang) ? (document.documentElement.lang as Lang) : "en"],
    {
      timeZone: "Asia/Riyadh",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    },
  );

/** The name of a catalog row: Arabic in Arabic; English in English and Urdu (rows have no Urdu name). */
export function useName() {
  const { lang } = useLang();
  return (row: { nameAr: string; nameEn: string } | undefined | null) =>
    row ? (lang === "ar" ? row.nameAr : row.nameEn) : "";
}

/** The language picker shown on every screen. */
export function LangSwitch() {
  const { lang, setLang } = useLang();
  const t = useT();
  return (
    <select
      className="lang"
      aria-label={t("language")}
      value={lang}
      onChange={(e) => setLang(e.target.value as Lang)}
    >
      {LANGS.map((l) => (
        <option key={l.lang} value={l.lang}>
          {l.label}
        </option>
      ))}
    </select>
  );
}
