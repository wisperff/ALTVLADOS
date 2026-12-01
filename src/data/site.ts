import type { IconName } from '@/components/Icon';

export type VenueFeature = {
  title: string;
  description: string;
  icon: IconName;
  image: string;
  objectPosition?: string;
};

export type Show = {
  id: string;
  day: string;
  month: string;
  dateTime: string;
  time: string;
  title: string;
  tag: string;
  price: string;
  age: string;
  embedUrl?: string;
};

export type TicketOperator =
  | 'demo'
  | 'qtickets'
  | 'ticketscloud'
  | 'yandex'
  | 'timepad';

// Единственная точка редактирования контента.
// Неизвестные сведения оставлены пустыми.
export const site = {
    notFound: {
        code: '404',
        title: 'Страница не найдена',
        action: 'На главную',
    },
    name: 'Altzavod',
    alias: 'Altfactory',
    metadata: {
        title: 'Altzavod / Altfactory — концерты и живая музыка',
        description: 'Афиша и новости Altzavod / Altfactory. Фотографии площадки, анонсы концертов и связь в Telegram.'
    },
    navigation: [
        {
            label: 'Афиша',
            href: '#shows'
        },
        {
            label: 'О площадке',
            href: '#venue'
        },
        {
            label: 'Контакты',
            href: '#contacts'
        }
    ],
    ui: {
        tickets: 'Билеты',
        menu: 'Открыть меню',
        closeMenu: 'Закрыть меню',
        home: 'Altzavod — на главную',
        skip: 'Перейти к содержимому',
        backToTop: 'Наверх',
        navigationLabel: 'Навигация по сайту',
        theme: {
            switchToLight: 'Переключить на светлую тему',
            switchToDark: 'Переключить на тёмную тему'
        }
    },
    hero: {
        eyebrow: 'Независимая концертная площадка',
        title: 'ALTZAVOD',
        tagline: 'Громко. Вживую. По-своему.',
        description: 'Концерты, лайнапы и новости площадки. Следи за анонсами в Telegram.',
        primary: 'Афиша и билеты',
        secondary: 'Открыть Telegram',
        visualAlt: 'Логотип Altzavod / Altfactory: миндалевидный глаз со смещёнными влево концентрическими кольцами и 18 неровными лучами',
        visualLabel: 'Только живой звук',
        scroll: 'К афише',
        ticker: ['ALTZAVOD', 'ГРОМКО', 'ЖИВОЙ ЗВУК', 'ALTFACTORY', 'ПО-СВОЕМУ']
    },
    showsSection: {
        eyebrow: 'БЛИЖАЙШИЕ СОБЫТИЯ',
        title: 'АФИША',
        // TODO: перед публикацией афиши добавить проверенные события и подключить билетного оператора, затем включить 'live'.
        mode: 'placeholder' as 'placeholder' | 'demo' | 'live',
        emptyLabel: 'АНОНСЫ ГОТОВЯТСЯ',
        emptyTitle: 'Новая афиша — скоро.',
        emptyDescription: 'Даты и лайнапы появятся здесь. Первые анонсы — в Telegram.',
        status: 'Анонсы готовятся',
        demoLabel: 'Демонстрация афиши',
        demoNote: 'Это примеры: артисты, даты и цены вымышлены. Билеты не продаются.',
        buyLabel: 'Купить билет',
        liveLabel: 'Ближайшие концерты',
        telegramLabel: 'Открыть Telegram'
    },
    // Только вымышленные примеры для demo, не реальные события или ID оператора.
    shows: [
        {
            id: 'demo-1',
            day: '21',
            month: 'НОЯ',
            dateTime: '2027-11-21T19:00:00+03:00',
            time: '19:00',
            title: 'Электрический вечер',
            tag: 'Концерт',
            price: 'от 1 200 ₽',
            age: '18+',
        },
        {
            id: 'demo-2',
            day: '28',
            month: 'НОЯ',
            dateTime: '2027-11-28T18:00:00+03:00',
            time: '18:00',
            title: 'Новая волна',
            tag: 'Фест',
            price: 'от 900 ₽',
            age: '18+',
        },
        {
            id: 'demo-3',
            day: '05',
            month: 'ДЕК',
            dateTime: '2027-12-05T22:00:00+03:00',
            time: '22:00',
            title: 'После полуночи',
            tag: 'Вечеринка',
            price: 'от 700 ₽',
            age: '18+',
        },
    ] satisfies Show[],
    tickets: {
        // Оператор и его URL заполняются владельцем по договору и документации сервиса.
        // До подключения реальных продаж сохраняйте demo.
        provider: 'demo' as TicketOperator,
        // HTTPS URL виджета из кабинета; Show.embedUrl может переопределить его для события.
        embedUrl: '',
        // Необязательный официальный HTTPS скрипт, только внутри открытых билетов.
        scriptUrl: '',
        // Реальная оферта оператора для модалки и, по умолчанию, футера.
        offerUrl: '',
        title: 'Билеты в Altzavod',
        description: 'Билеты на концерты Altzavod / Altfactory.',
        demoLabel: 'ДЕМОНСТРАЦИЯ БИЛЕТНОГО ОКНА',
        demoTitle: 'Билеты пока\nне продаются',
        demoDescription: 'Это демонстрация окна. Оплаты, списаний и сбора данных здесь нет. Продажи откроются после подключения билетного оператора.',
        demoAction: 'Понятно, жду анонсов',
        demoStatus: 'Продажи не открыты',
        closeLabel: 'Закрыть билетное окно',
        fallbackLabel: 'Открыть у билетного оператора',
        methods: ['СБП', 'Карты РФ'],
        methodsNote: 'Способы оплаты после подключения оператора',
        offerLabel: 'Оферта билетного оператора',
        loadingLabel: 'Загружаем билетное окно…',
        configError: 'Билетный оператор пока не подключён. Следи за анонсами.',
        securityNote: 'Оплата и обработка данных — на стороне билетного оператора.',
    },
    venue: {
        eyebrow: 'ПРОСТРАНСТВО',
        title: 'СВОЙ ЗВУК.\nСВОИ ЛЮДИ.',
        description: 'Сцена, студия и зона отдыха. Так выглядит Altzavod / Altfactory изнутри.',
        placeholderNote: 'Подробности концертов — в Telegram площадки.',
        features: [
            {
                title: 'Живой звук',
                description: 'Сцена, инструменты и музыка вживую.',
                icon: 'sound',
                image: '/images/venue/effects-rack.webp',
                objectPosition: '55% 45%',
            },
            {
                title: 'Свет и атмосфера',
                description: 'Красные панели, картины и свет в зале.',
                icon: 'spark',
                image: '/images/venue/vinyl-ceiling.webp',
                objectPosition: '55% 35%',
            },
            {
                title: 'Место для встреч',
                description: 'Зона отдыха, чтобы поговорить до и после концерта.',
                icon: 'people',
                image: '/images/venue/lounge.webp',
                objectPosition: '55% 65%',
            },
            {
                title: 'Студия',
                description: 'Микрофоны, инструменты и микшерный пульт.',
                icon: 'faders',
                image: '/images/venue/mixing-desk.webp',
                objectPosition: '55% 55%',
            },
        ] satisfies VenueFeature[],
        gallery: [
            {
                src: '/images/venue/stage.webp',
                alt: 'Сцена Altzavod с барабанной установкой, микрофонными стойками и красными панелями',
                label: 'СЦЕНА',
            },
            {
                src: '/images/venue/lounge.webp',
                alt: 'Зона отдыха с белым диваном, картинами и фиолетовым радиатором',
                label: 'ЗОНА ОТДЫХА',
            },
            {
                src: '/images/venue/studio.webp',
                alt: 'Общий вид студии с микшерным пультом, клавишными и белыми акустическими панелями',
                label: 'СТУДИЯ',
            },
            {
                src: '/images/venue/painted-guitar.webp',
                alt: 'Расписная акустическая гитара рядом с клавишным инструментом',
                label: 'РАСПИСНАЯ ГИТАРА',
            },
            {
                src: '/images/venue/mixing-desk.webp',
                alt: 'Микшерный пульт у рабочего стола с двумя мониторами',
                label: 'МИКШЕРНЫЙ ПУЛЬТ',
            },
            {
                src: '/images/venue/vocal-microphone.webp',
                alt: 'Студийный микрофон с поп-фильтром перед белыми акустическими панелями',
                label: 'МИКРОФОН',
            },
            {
                src: '/images/venue/effects-rack.webp',
                alt: 'Стойка со звуковыми процессорами и эквалайзерами с тёплой подсветкой',
                label: 'ЗВУКОВАЯ АППАРАТУРА',
            },
            {
                src: '/images/venue/vintage-keys.webp',
                alt: 'Клавиши и красные переключатели винтажного клавишного инструмента крупным планом',
                label: 'КЛАВИШИ',
            },
            {
                src: '/images/venue/red-phone.webp',
                alt: 'Красный дисковый телефон на полке среди пластинок, книг и рисунков',
                label: 'КРАСНЫЙ ТЕЛЕФОН',
            },
            {
                src: '/images/venue/vinyl-ceiling.webp',
                alt: 'Виниловые пластинки на потолке зоны отдыха',
                label: 'ВИНИЛ НАД ГОЛОВОЙ',
            },
            {
                src: '/images/venue/painted-wood.webp',
                alt: 'Декоративная стена из деревянных торцов с цветными пятнами',
                label: 'ДЕТАЛИ ПРОСТРАНСТВА',
            },
            {
                src: '/images/venue/bicycle.webp',
                alt: 'Синий велосипед с растениями, подвешенный под потолком среди виниловых пластинок',
                label: 'ВЕЛОСИПЕД ПОД ПОТОЛКОМ',
            },
        ],
        galleryNote: 'Фотографии Altzavod / Altfactory: сцена, студия и пространство для встреч.',
    },
    contacts: {
        eyebrow: 'СВЯЗЬ И ДЕТАЛИ',
        title: 'КОНТАКТЫ',
        telegram: {
            title: 'Анонсы и связь — в Telegram',
            description: 'Концертные анонсы, лайнапы и новости — в закрытой группе Telegram.',
            buttonLabel: 'Открыть Telegram',
            pendingLabel: 'Ссылка скоро появится',
            // Существующий канал; владелец подтверждает его перед запуском. null отключает внешний переход.
            href: 'https://t.me/altzavod' as string | null,
        },
        // Заполняйте только подтверждённые HTTPS / mailto: / tel: контакты; null не отображается.
        other: [
            { label: 'ВКонтакте', href: null as string | null },
            { label: 'Email', href: null as string | null }
        ]
    },
    cookies: {
        storageKey: 'altzavod-cookie-choice-v1',
        title: 'Cookies',
        description: 'Сохраняем выбор. Cookies билетов — у оператора.',
        acceptLabel: 'Понятно',
        rejectLabel: 'Не сохранять выбор',
        policyLabel: 'Подробнее',
    },
    footer: {
        copyright: 'Altzavod / Altfactory',
        tagline: 'Увидимся у сцены.',
        // TODO: до публикации заменить заглушку проверенным наименованием владельца площадки.
        legalName: 'Реквизиты площадки — скоро',
        // TODO: до публикации добавить проверенные реквизиты: юрлицо / ИП, ИНН и ОГРН / ОГРНИП.
        legalDetails: 'Юрлицо / ИП, ИНН и ОГРН / ОГРНИП заполняются владельцем до начала продаж.',
        privacy: {
            label: 'Политика ПДн',
            title: 'Информация о данных',
            body: 'На этом сайте нет форм обратной связи, подписки и собственных платёжных полей. Выбор баннера сохраняется локально в браузере. Билетный оператор обрабатывает данные по своим правилам. Полная политика с реквизитами оператора должна быть добавлена владельцем до публичного запуска.',
            // TODO: до публикации указать политику ПДн с проверенными реквизитами оператора данных.
            href: null as string | null,
        },
        offer: {
            label: 'Оферта билетного оператора',
            // Необязательное переопределение tickets.offerUrl только для футера.
            href: null as string | null,
            pendingLabel: 'Оферта — после подключения продаж',
        },
        credit: 'Делаем громче.',
    },
} as const;

