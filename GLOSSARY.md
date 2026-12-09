# Okten Fuel Operations / عمليات الوقود في أوكتن

The language of moving fuel from an Aramco booking to an Okten station, and of reconciling each station's sales, stock and takings shift by shift.

لغة نقل الوقود من حجز أرامكو إلى محطات أوكتن، ومطابقة مبيعات كل محطة ومخزونها ومتحصلاتها وردية بوردية.

Each entry gives the English term, the Arabic term, a definition in both languages, and words to avoid.

## Organization and people / المنظمة والأشخاص

**Station / محطة**:
One of Okten's petrol stations, identified by a station code (OKT-001…) and belonging to one **Region**.
إحدى محطات أوكتن، لها رمز (OKT-001…) وتتبع **منطقة** واحدة.
_Avoid_: Branch (فرع), petrol pump, site

**Region / منطقة**:
One of Okten's five geographic groups of **Stations** (Eastern, Central, Western, Northern, Southern), owned by one **Movement supervisor** at a time.
إحدى المناطق الخمس التي تُجمَّع فيها **المحطات**، ويملكها **مشرف حركة** واحد في كل وقت.
_Avoid_: Area, zone

**Station supervisor / مشرف المحطة**:
The person responsible for one **Station**, who closes its **Shifts**, raises its **Fuel requests** and confirms **Receipts**.
المسؤول عن **محطة** واحدة؛ يقفل **وردياتها** ويرفع **طلبات الوقود** ويؤكد **الاستلام**.
_Avoid_: Station manager, branch user

**Attendant / عامل الوردية**:
A person working the pumps during a **Shift**, recorded only by name on that shift.
من يعمل على الطلمبات خلال **الوردية**، ويُسجَّل باسمه فقط.
_Avoid_: Cashier, worker account

**Movement supervisor / مشرف الحركة**:
A regional dispatcher at Okten who takes, approves and books **Fuel requests** and assigns them to **Carriers**.
منسق إقليمي في أوكتن يستلم **طلبات الوقود** ويعتمدها ويحجزها ويسندها إلى **شركات النقل**.
_Avoid_: Supply team, logistics officer

**Region owner / مالك المنطقة**:
The **Movement supervisor** who currently owns a **Region**, either by assignment or by **Vacation cover**.
**مشرف الحركة** المسؤول حاليًا عن **منطقة**، بالتعيين أو **بتغطية الإجازة**.

**Vacation cover / تغطية الإجازة**:
A dated period in which one **Movement supervisor** owns another's **Regions**.
فترة محددة بتواريخ يتولى فيها **مشرف حركة** مناطق مشرف آخر.
_Avoid_: Delegation, substitute

**Management / الإدارة**:
Okten staff who see every **Region** and keep the settings, users and limits.
موظفو أوكتن الذين يرون كل المناطق ويديرون الإعدادات والمستخدمين والحدود.
_Avoid_: Super user, owner

## Station equipment / تجهيزات المحطة

**Product / منتج**:
A grade of fuel Okten sells: 91, 95, 98 or Diesel.
نوع الوقود الذي تبيعه أوكتن: 91 أو 95 أو 98 أو ديزل.
_Avoid_: Fuel type, material

**Tank / خزان**:
An underground store of one **Product** at a **Station**, with a fixed capacity in litres; a **Station** may have more than one **Tank** of the same **Product**.
خزان أرضي لـ**منتج** واحد في **محطة**، بسعة ثابتة باللتر؛ وقد يكون للمحطة أكثر من خزان لنفس المنتج.

**Pump / طلمبة**:
A dispenser at a **Station** that carries one or more **Nozzles**.
جهاز التعبئة في **المحطة**، ويحمل **مسدسًا** واحدًا أو أكثر.
_Avoid_: Using "pump" for a single nozzle

**Nozzle / مسدس**:
One hose of a **Pump**, drawing from one **Tank**, with its own cumulative **Meter**.
خرطوم واحد في **الطلمبة** يسحب من **خزان** واحد، وله **عداد** تراكمي خاص به.
_Avoid_: Pump (طلمبة) when one hose is meant, gun

**Meter / عداد**:
The cumulative litre counter on a **Nozzle**; it only goes up.
عداد اللترات التراكمي على **المسدس**؛ لا يقل أبدًا.
_Avoid_: Totalizer, counter

**Station QR code / رمز المحطة**:
The code fixed at a **Station** that a **Driver** checks to prove the truck is at the right **Station**.
الرمز المثبت في **المحطة** يتحقق منه **السائق** ليثبت أن الشاحنة في المحطة الصحيحة.

## Supply / التوريد

**Fuel request / طلب وقود**:
One truckload of one **Product** for one **Station**, from the station's ask to its **Receipt**.
حمولة شاحنة واحدة من **منتج** واحد **لمحطة** واحدة، من طلب المحطة حتى **استلامها**.
_Avoid_: Order, trip, load (as the record), Rad request

**Request owner / مالك الطلب**:
The **Movement supervisor** who took a **Fuel request** and answers for it until it closes.
**مشرف الحركة** الذي استلم **طلب الوقود** ويتحمل مسؤوليته حتى إغلاقه.
_Avoid_: Assignee, handler

**Delivery station / محطة التسليم**:
The **Station** a **Fuel request** is delivered to; it is the requesting **Station** unless an allowed user moves it.
**المحطة** التي يُسلَّم إليها **طلب الوقود**؛ هي المحطة الطالبة ما لم يغيّرها مستخدم مخوَّل.
_Avoid_: Destination, drop

**Aramco booking / حجز أرامكو**:
The loading slot a **Movement supervisor** books by hand on Aramco's website for one **Fuel request**, identified by its booking number.
موعد التحميل الذي يحجزه **مشرف الحركة** يدويًا في موقع أرامكو لطلب وقود واحد، ويُعرَف برقم الحجز.
_Avoid_: Aramco order, reservation

**Rad number / رقم الرد**:
Aramco's shipment number recorded on an **Aramco booking**.
رقم الشحنة لدى أرامكو، ويُسجَّل مع **حجز أرامكو**.

**Loading terminal / مكان التحميل**:
The Aramco terminal where a truck loads, set by the **Station**'s terminal.
محطة أرامكو التي تُحمَّل منها الشاحنة، وتُحدَّد حسب المحطة.
_Avoid_: Warehouse (مستودع), depot, "station" (محطة) for a terminal

**Carrier / شركة النقل**:
An outside transport company that delivers **Fuel requests** with its own trucks and **Drivers**.
شركة نقل خارجية توصل **طلبات الوقود** بشاحناتها و**سائقيها**.
_Avoid_: Transporter, company trucks, fleet

**Dispatcher / منسق شركة النقل**:
The person at a **Carrier** who accepts or rejects **Carrier jobs** and names the **Driver** and truck.
الشخص في **شركة النقل** الذي يقبل **مهام النقل** أو يرفضها ويحدد **السائق** والشاحنة.

**Driver / السائق**:
The person who drives the truck for one **Carrier job**, known by name, mobile and plate.
من يقود الشاحنة في **مهمة نقل**، ويُعرَف بالاسم والجوال ورقم اللوحة.

**Carrier job / مهمة نقل**:
A **Fuel request** as its **Carrier** sees and works it.
**طلب الوقود** كما تراه **شركة النقل** وتنفذه.
_Avoid_: Trip, assigned request (الطلب المسند)

**Job link / رابط المهمة**:
A link a **Driver** opens to record one **Carrier job**, without an account.
رابط يفتحه **السائق** ليسجل **مهمة نقل** واحدة دون حساب.

**Due time / موعد التسليم المستحق**:
The time by which a **Carrier** should deliver, set when the **Fuel request** is assigned.
الوقت الذي يجب أن تسلّم فيه **شركة النقل**، ويُحدَّد عند إسناد الطلب.
_Avoid_: Deadline, SLA

**QR skipped / تجاوز الرمز**:
A delivery where the **Station supervisor** confirmed the truck by its plate because the **Station QR code** could not be checked.
تسليم أكّد فيه **مشرف المحطة** الشاحنة برقم لوحتها لتعذر التحقق من **رمز المحطة**.

**Delivery note / سند التسليم**:
The **Carrier**'s paper for a delivered load, kept as a photo or PDF.
مستند **شركة النقل** للحمولة المسلّمة، يُحفظ صورةً أو PDF.
_Avoid_: Waybill, invoice

**Not delivered reason / سبب عدم التسليم**:
The reason, from a fixed list, a **Carrier job** ended without unloading.
سبب انتهاء **مهمة النقل** دون تفريغ، يُختار من قائمة ثابتة.

**Receipt / استلام المحطة**:
The **Station supervisor**'s confirmation of a delivered load, with the **Dip** before and after and the litres received for each **Tank** it went into; it counts in the **Shift** whose hours include the **Dip** after unloading.
تأكيد **مشرف المحطة** للحمولة المسلَّمة، مع **القياس** قبل التفريغ وبعده والكمية المستلمة لكل **خزان** فُرّغ فيه؛ ويُحتسب في **الوردية** التي يقع القياس بعد التفريغ ضمن ساعاتها.
_Avoid_: Receiving note, GRN, partial receipt (a load is received whole or **Not delivered**)

**External delivery / توريد خارجي**:
A load an Okten **Movement supervisor** books and a **Carrier** delivers to a customer outside Okten's **Stations**; it never touches **Station** stock.
حمولة يحجزها **مشرف الحركة** وتوصلها **شركة النقل** لعميل خارج محطات أوكتن، ولا تمس مخزون أي محطة.
_Avoid_: Bulk (بلك), external station, customer order

### Litres of a load / كميات الحمولة

**Requested litres / الكمية المطلوبة**: what the **Station** asked for. الكمية التي طلبتها **المحطة**.

**Booked litres / الكمية المحجوزة**: what the **Aramco booking** is for. الكمية في **حجز أرامكو**.

**Loaded litres / الكمية المحمّلة**: what the **Driver** recorded at the **Loading terminal**. ما سجله **السائق** عند التحميل.

**Delivered litres / الكمية المسلّمة**: what the **Carrier** says it unloaded. ما تقول **شركة النقل** إنها فرّغته.

**Received litres / الكمية المستلمة**: what the **Station supervisor** confirms in the **Receipt**; the only quantity that enters **Stock**. ما يؤكده **مشرف المحطة** في **الاستلام**؛ وهي وحدها التي تدخل المخزون.

**Delivery variance / فرق التسليم**:
The gap between **Received litres** and **Delivered litres** of one **Fuel request**.
الفرق بين **الكمية المستلمة** و**الكمية المسلّمة** في طلب وقود واحد.
_Avoid_: Quantity variance, shortage, "variance" alone

### Fuel request statuses / حالات طلب الوقود

**New / جديد**: raised by the **Station**, not yet taken.
**Taken / قيد المراجعة**: a **Movement supervisor** has become its **Request owner**.
**Approved / معتمد**: agreed, waiting for an **Aramco booking**.
**Rejected / مرفوض**: refused, with a reason.
**Assigned / بانتظار شركة النقل**: booked and given to a **Carrier**.
**Accepted / مقبول**: the **Dispatcher** named the **Driver** and truck.
**In transit / في الطريق**: loaded at the **Loading terminal**.
**Delivered / بانتظار تأكيد المحطة**: unloaded at the **Delivery station**, waiting for its **Receipt**.
**Not delivered / لم يُسلَّم**: ended without unloading, with a **Not delivered reason**.
**Completed / مكتمل**: received within the **Delivery variance** limit.
**Variance / فرق تسليم**: received beyond the **Delivery variance** limit, closed by the **Request owner** with a review note.
**Cancelled / ملغى**: withdrawn before loading.

## Shift close / إقفال الوردية

**Shift / وردية**:
One of a **Station**'s two 12-hour work periods in a **Business day**, Morning or Night (by default 06:00 to 18:00 and 18:00 to 06:00), closed once with readings, **Dips** and **Takings**.
إحدى فترتي العمل في **يوم العمل** (صباحية أو مسائية، 12 ساعة، افتراضيًا من 06:00 إلى 18:00 ومن 18:00 إلى 06:00)، تُقفل مرة واحدة بالقراءات و**القياسات** و**المتحصلات**.
_Avoid_: Daily close, Evening shift

**Business day / يوم العمل**:
The day a **Station**'s Morning **Shift** and the Night **Shift** that follows it belong to; a Night **Shift** belongs to the day it starts on.
اليوم الذي تتبعه الوردية الصباحية للمحطة والوردية المسائية التي تليها؛ فالوردية المسائية تتبع اليوم الذي بدأت فيه.
_Avoid_: Calendar date

**Meter reading / قراءة العداد**:
The value of a **Nozzle**'s **Meter** at the end of a **Shift**; the previous reading is the one the last **Shift** handed over.
قيمة **عداد** **المسدس** في نهاية **الوردية**؛ والقراءة السابقة هي التي سلّمتها الوردية الماضية.
_Avoid_: Counter reading, totalizer reading

**Counter photo / صورة العداد**:
The photo that proves a **Meter reading**.
الصورة التي تثبت **قراءة العداد**.

**Dispensed litres / اللترات المصروفة**:
Litres sold through a **Nozzle** or **Tank** in a **Shift**: current minus previous **Meter reading**.
اللترات المباعة عبر **مسدس** أو **خزان** خلال **الوردية**: القراءة الحالية ناقص السابقة.
_Avoid_: Sales (for litres), consumption

**Dip / القياس الفعلي**:
The quantity a **Station** measures in a **Tank** by hand.
الكمية التي تقيسها **المحطة** يدويًا في **الخزان**.
_Avoid_: Actual stock, gauge reading

**Book balance / الرصيد الدفتري**:
What a **Tank** should hold at the end of a **Shift**: opening **Dip** plus **Received litres** minus **Dispensed litres**.
ما يجب أن يحتويه **الخزان** في نهاية **الوردية**: القياس الافتتاحي + المستلم − المصروف.
_Avoid_: Expected stock, system stock

**Stock variance / فرق المخزون**:
The **Dip** minus the **Book balance** of a **Tank** for a **Shift**.
**القياس الفعلي** ناقص **الرصيد الدفتري** للخزان في **الوردية**.
_Avoid_: Shortage, loss, "variance" alone

**Stock / المخزون**:
The litres in a **Tank**, always the sum of its **Stock movements**.
اللترات في **الخزان**، وهي دائمًا مجموع **حركات المخزون**.
_Avoid_: Balance (as an editable number)

**Stock movement / حركة مخزون**:
One change to a **Tank**'s **Stock**: a **Receipt**, a sale, a **Stock variance** adjustment or a **Correction**.
تغيير واحد في **مخزون** **الخزان**: استلام أو بيع أو تسوية فرق أو **تصحيح**.

**Days of cover / أيام التغطية**:
How many days a **Tank**'s **Stock** lasts at the last seven days' average sales.
عدد الأيام التي يكفيها **مخزون** **الخزان** بمتوسط مبيعات آخر سبعة أيام.

### Money / المال

**Pump price / سعر اللتر**:
The VAT-inclusive price per litre of a **Product**, in force from a date; the price at a **Shift**'s start applies to the whole **Shift**.
سعر اللتر شاملًا الضريبة لـ**منتج**، ساريًا من تاريخ؛ وسعر بداية **الوردية** يطبق عليها كلها.
_Avoid_: Net price, cost price

**Nozzle sales / مبيعات المسدسات**:
**Dispensed litres** times the **Pump price**, in SAR, for a **Shift**.
**اللترات المصروفة** × **سعر اللتر** بالريال، لوردية.
_Avoid_: Revenue, takings

**Takings / المتحصلات**:
The money a **Shift** collected, split by **Payment method**.
المبالغ التي حصّلتها **الوردية**، موزعة حسب **طريقة الدفع**.
_Avoid_: Sales, cash (for all methods), collections

**Payment method / طريقة الدفع**:
A way customers pay, from a list **Management** keeps: cash, POS, bank transfer, company fuel card.
طريقة سداد العميل من قائمة تديرها **الإدارة**: نقدًا، شبكة، تحويل بنكي، بطاقة وقود الشركات.

**Cash gap / العجز أو الزيادة النقدية**:
**Takings** minus **Nozzle sales** for a **Shift**: a shortage when negative, a surplus when positive.
**المتحصلات** ناقص **مبيعات المسدسات** للوردية: عجز إن كان سالبًا وزيادة إن كان موجبًا.
_Avoid_: Cash variance, difference

**Daily sheet / الكشف اليومي**:
The printed record of one **Station**'s **Business day**, signed on paper by the attendant, **Station supervisor** and **Movement supervisor**.
السجل المطبوع ليوم عمل **محطة** واحدة، يوقّعه ورقيًا العامل و**مشرف المحطة** و**مشرف الحركة**.
_Avoid_: Daily report, sales movement sheet

### Corrections / التصحيحات

**Correction / تصحيح**:
A change **Management** makes to a closed **Shift**, recorded beside the original with a reason, never by editing it.
تعديل تجريه **الإدارة** على **وردية** مقفلة، يُسجَّل بجانب الأصل مع السبب دون تعديله.
_Avoid_: Edit, amendment, reopening

**Day lock / قفل اليوم**:
The point after which a **Business day**'s figures no longer change; later **Corrections** post to the next open day.
النقطة التي لا تتغير بعدها أرقام **يوم العمل**؛ وتُرحَّل التصحيحات اللاحقة إلى أول يوم مفتوح.

**Missing shift / وردية متأخرة**:
A **Shift** not closed within the allowed time after it ends.
**وردية** لم تُقفل خلال المدة المسموحة بعد انتهائها.

## Carrier performance / أداء شركات النقل

**On time / في الموعد**:
A **Carrier job** delivered by its **Due time**.
**مهمة نقل** سُلِّمت قبل **موعد التسليم المستحق**.

**Carrier score / تقييم شركة النقل**:
A **Carrier**'s weighted mark over a period: 40% **On time**, 30% acceptance, 30% delivery success.
درجة **شركة النقل** المرجّحة خلال فترة: 40% الالتزام بالموعد، 30% القبول، 30% نجاح التسليم.
_Avoid_: Rating, KPI
