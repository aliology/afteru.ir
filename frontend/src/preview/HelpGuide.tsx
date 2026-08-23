import { SmoothDetails } from "./SmoothDetails";

type HelpGuideContext = "home" | "login";

interface HelpGuideFeatureBlock {
  id: string;
  title: string;
  paragraphs?: string[];
  bullets?: string[];
  extraTitle?: string;
  extraBullets?: string[];
  note?: string;
}

interface HelpGuideSection {
  id: string;
  eyebrow: string;
  title: string;
  paragraphs?: string[];
  steps?: string[];
  bullets?: string[];
  featureBlocks?: HelpGuideFeatureBlock[];
}

const guideNavItems = [
  ["شروع سریع", "guide-start"],
  ["حساب کاربری", "guide-account"],
  ["ایمیل", "guide-email"],
  ["رمز عبور", "guide-password"],
  ["نام نمایشی", "guide-display-name"],
  ["ارتباط با دیگران", "guide-connections"],
  ["امکانات", "guide-features"],
  ["علامت گیره", "guide-attachment"],
  ["تماس", "guide-calls"],
  ["نوتیفیکیشن", "guide-notifications"]
] as const;

const guideSections: HelpGuideSection[] = [
  {
    id: "guide-start",
    eyebrow: "شروع سریع",
    title: "🕊️ چطور afteru را نصب کنیم؟",
    paragraphs: [
      "اگر گوشی‌تان اندروید است، خیلی ساده است. وارد سایت afteru.ir شوید و روی گزینه دانلود اپلیکیشن بزنید.",
      "اگر گوشی‌تان آیفون است، برای استفاده از afteru نیازی به نصب از App Store ندارید. می‌توانید سایت را به صفحه اصلی گوشی اضافه کنید تا مثل اپ از آن استفاده کنید."
    ],
    steps: [
      "وارد سایت afteru.ir شوید.",
      "در مرورگر Safari، پایین صفحه روی آیکون Share بزنید. (همان مربع با فلش رو به بالا)",
      "کمی به پایین اسکرول کنید.",
      "گزینه Add to Home Screen را انتخاب کنید.",
      "تمام — حالا آیکون afteru روی صفحه اصلی گوشی شماست."
    ]
  },
  {
    id: "guide-account",
    eyebrow: "حساب کاربری",
    title: "✍️ چطور در afteru ثبت‌نام یا وارد شویم؟",
    paragraphs: [
      "اگر اینجایید یعنی نصب را عالی انجام داده‌اید 🎉",
      "برای ثبت‌نام فقط کافی است اطلاعات خواسته‌شده را وارد کنید. اما یک نکته خیلی مهم وجود دارد: حتماً اطلاعاتی که وارد می‌کنید را برای خودتان جایی یادداشت کنید.",
      "چون afteru برای امنیت و سادگی، ایمیل‌ها را احراز نمی‌کند. یعنی شما می‌توانید هر ایمیلی که خواستید وارد کنید، حتی اگر واقعی نباشد."
    ],
    bullets: [
      "امکان بازیابی رمز عبور وجود ندارد.",
      "اگر اطلاعات‌تان را فراموش کنید، ما نمی‌توانیم حساب را برگردانیم.",
      "در این حالت باید یک حساب جدید بسازید."
    ]
  },
  {
    id: "guide-email",
    eyebrow: "ایمیل",
    title: "📧 آیا ایمیلی که وارد می‌کنیم باید واقعی باشد؟",
    paragraphs: [
      "نه. هیچ نیازی نیست ایمیل واقعی باشد.",
      "شما می‌توانید هر ایمیلی که دوست دارید وارد کنید، مثلاً: Darammirambetehran@gmail.com",
      "فقط خیلی مهم است که همان ایمیلی که وارد کرده‌اید را برای خودتان نگه دارید، چون برای ورود دوباره و پیدا کردن شما توسط دیگران لازم می‌شود."
    ]
  },
  {
    id: "guide-password",
    eyebrow: "رمز عبور",
    title: "🔐 برای رمز عبور چه چیزی وارد کنیم؟",
    paragraphs: [
      "رمز عبور می‌تواند هر چیزی باشد که خودتان انتخاب می‌کنید. فقط حتماً آن را جایی امن یادداشت کنید.",
      "چون اگر رمز را فراموش کنید، باید دوباره حساب جدید بسازید."
    ],
    bullets: [
      "امکان بازیابی رمز وجود ندارد.",
      "ما هم نمی‌توانیم کمکی به برگرداندن آن بکنیم.",
      "بهتر است اطلاعات ورود را در یک جای امن برای خودتان نگه دارید."
    ]
  },
  {
    id: "guide-display-name",
    eyebrow: "نام نمایشی",
    title: "👤 اسم حساب چه باشد؟",
    paragraphs: [
      "در قسمت نام، هر اسمی که دوست دارید وارد کنید.",
      "طرف مقابل شما را با همان نام می‌بیند."
    ]
  },
  {
    id: "guide-connections",
    eyebrow: "ارتباط با دیگران",
    title: "👨‍👩‍👧‍👦 چطور با خانواده یا دوستانم ارتباط بگیرم؟",
    paragraphs: [
      "برای اینکه بتوانید با کسی در afteru صحبت کنید، او هم باید در afteru ثبت‌نام کرده باشد.",
      "بعد از ثبت‌نام، لازم است ایمیلی را که با آن حساب ساخته به شما بگوید. شما آن ایمیل را در قسمت جستجو وارد می‌کنید، و اگر حسابی با آن ایمیل وجود داشته باشد، وارد گفت‌وگوی خصوصی با او می‌شوید."
    ],
    bullets: [
      "طرف مقابل باید عضو afteru باشد.",
      "باید ایمیلی که با آن ثبت‌نام کرده را به شما بدهد.",
      "شما همان ایمیل را جستجو می‌کنید.",
      "گفت‌وگو شروع می‌شود 🎉"
    ]
  },
  {
    id: "guide-features",
    eyebrow: "امکانات",
    title: "امکانات afteru",
    featureBlocks: [
      {
        id: "guide-microphone",
        title: "🎙️ میکروفون چه کاری انجام می‌دهد؟",
        paragraphs: [
          "با زدن روی علامت میکروفون، مرورگر از شما اجازه دسترسی به میکروفون می‌خواهد. بعد از اینکه اجازه بدهید، می‌توانید صدا ضبط و ارسال کنید.",
          "بهتر است ویس‌ها را کوتاه بفرستید، مثلاً حداکثر حدود ۱ دقیقه. اینطوری ارسال‌شان سریع‌تر و راحت‌تر انجام می‌شود.",
          "نکته مهم: ویس‌ها بعد از ۲۴ ساعت پاک می‌شوند."
        ]
      },
      {
        id: "guide-attachment",
        title: "📎 علامت گیره چیست؟",
        paragraphs: [
          "با علامت گیره می‌توانید عکس ارسال کنید.",
          "نکته مهم: عکس‌ها هم دائمی نیستند و بعد از ۱۲ ساعت پاک می‌شوند."
        ]
      },
      {
        id: "guide-calls",
        title: "📞 تماس صوتی و تصویری چطور کار می‌کند؟",
        paragraphs: [
          "afteru امکان تماس صوتی و تصویری دارد، اما لازم است یک نکته مهم را بدانید: به خاطر محدودیت‌های فنی سرور، تماس‌ها مثل تماس‌های عادی در واتساپ، فیس‌تایم یا گوگل میت زنده و لحظه‌ای نیستند.",
          "تماس صوتی حالت نیمه‌دوطرفه دارد، شبیه بی‌سیم یا واکی‌تاکی."
        ],
        bullets: [
          "وقتی شما دکمه سبز را نگه می‌دارید و صحبت می‌کنید، طرف مقابل فقط می‌شنود.",
          "در همان لحظه اگر او صحبت کند، صدایش برای شما ارسال نمی‌شود.",
          "وقتی نوبت او شد، او باید دکمه سبز را بزند و صحبت کند تا شما شنونده شوید."
        ],
        extraTitle: "تماس تصویری",
        extraBullets: [
          "۳ ثانیه از تصویر شما ضبط و ارسال می‌شود.",
          "بعد ۳ ثانیه از تصویر طرف مقابل ضبط و ارسال می‌شود.",
          "این روند تا وقتی تماس برقرار است ادامه پیدا می‌کند."
        ],
        note: "اگر تاخیر دیدید یا کیفیت تماس مثل اپ‌های بزرگ نبود، این رفتار طبیعی است و به محدودیت‌های فعلی سرور برمی‌گردد."
      },
      {
        id: "guide-notifications",
        title: "🔔 چطور نوتیفیکیشن را فعال کنیم؟",
        bullets: [
          "وارد تنظیمات شوید.",
          "به پایین صفحه اسکرول کنید.",
          "گزینه اعلان مرورگر را فعال کنید."
        ],
        note: "بعد از فعال شدن، پیام‌های جدید را راحت‌تر متوجه می‌شوید."
      }
    ]
  }
];

export function openHelpGuide(id: string) {
  const guideNode = document.getElementById(id);
  if (!guideNode) {
    return;
  }

  guideNode.dispatchEvent(new CustomEvent("smooth-details-open"));
  guideNode.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function HelpGuide({
  context = "home",
  id = "app-guide"
}: {
  context?: HelpGuideContext;
  id?: string;
}) {
  return (
    <SmoothDetails
      id={id}
      className={`app-guide app-guide-${context}`}
      summaryClassName="app-guide-summary"
      panelClassName="app-guide-panel"
      durationMs={340}
      summary={(
        <>
          <span className="app-guide-summary-copy">
            <span className="app-guide-summary-badge">راهنما</span>
            <span className="app-guide-summary-title">شروع، ثبت‌نام و استفاده از afteru</span>
            <span className="app-guide-summary-hint">برای دیدن توضیحات کامل بزنید</span>
          </span>
          <span className="app-guide-summary-icon" aria-hidden="true">
            <svg viewBox="0 0 20 20" fill="currentColor">
              <path d="M5.3 7.8a1 1 0 0 1 1.4 0L10 11l3.3-3.2a1 1 0 1 1 1.4 1.4l-4 3.9a1 1 0 0 1-1.4 0l-4-3.9a1 1 0 0 1 0-1.4z" />
            </svg>
          </span>
        </>
      )}
    >
      <div className="app-guide-hero">
        <div className="app-guide-hero-copy">
          <span className="app-guide-hero-label">راهنمای استفاده</span>
          <h2 className="app-guide-hero-title">همه چیز برای شروع سریع و بدون سردرگمی</h2>
          <p className="app-guide-hero-text">
            این راهنما کمک می‌کند afteru را راحت‌تر نصب کنید، حساب بسازید و بدانید هر قابلیت دقیقاً چه‌طور کار می‌کند.
          </p>
        </div>
        <div className="app-guide-hero-tags">
          {guideNavItems.map(([label, target]) => (
            <a href={`#${target}`} className="app-guide-hero-tag" key={target}>{label}</a>
          ))}
        </div>
      </div>
      <div className="app-guide-grid">
        {guideSections.map((section) => (
          <section id={section.id} className="app-guide-card" key={section.id}>
            <div className="app-guide-card-eyebrow">{section.eyebrow}</div>
            <h3 className="app-guide-card-title">{section.title}</h3>
            {section.paragraphs?.map((paragraph) => <p className="app-guide-card-text" key={paragraph}>{paragraph}</p>)}
            {section.steps ? (
              <ol className="app-guide-card-list app-guide-card-list-numbered">
                {section.steps.map((step) => <li key={step}>{step}</li>)}
              </ol>
            ) : null}
            {section.bullets ? (
              <ul className="app-guide-card-list">
                {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
              </ul>
            ) : null}
            {section.featureBlocks ? (
              <div className="app-guide-feature-stack">
                {section.featureBlocks.map((featureBlock) => (
                  <article id={featureBlock.id} className="app-guide-feature-block" key={featureBlock.id}>
                    <h4 className="app-guide-feature-title">{featureBlock.title}</h4>
                    {featureBlock.paragraphs?.map((paragraph) => <p className="app-guide-card-text" key={paragraph}>{paragraph}</p>)}
                    {featureBlock.bullets ? (
                      <ul className="app-guide-card-list">
                        {featureBlock.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                      </ul>
                    ) : null}
                    {featureBlock.extraTitle ? <div className="app-guide-feature-subtitle">{featureBlock.extraTitle}</div> : null}
                    {featureBlock.extraBullets ? (
                      <ul className="app-guide-card-list">
                        {featureBlock.extraBullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                      </ul>
                    ) : null}
                    {featureBlock.note ? <div className="app-guide-note">{featureBlock.note}</div> : null}
                  </article>
                ))}
              </div>
            ) : null}
          </section>
        ))}
      </div>
    </SmoothDetails>
  );
}
