const fs = require('node:fs');
const path = require('node:path');
const { hashPassword } = require('./auth');

const CATEGORIES = [
  { id: 'plumbing', name: 'Сантехника', icon: '🚿', description: 'Установка и ремонт смесителей, труб, бойлеров, устранение протечек' },
  { id: 'electrical', name: 'Электрика', icon: '⚡', description: 'Монтаж проводки, розеток, щитков, люстр и диагностика сети' },
  { id: 'appliances', name: 'Ремонт бытовой техники', icon: '🔧', description: 'Стиральные машины, холодильники, посудомоечные машины, кондиционеры' },
  { id: 'cleaning', name: 'Уборка и клининг', icon: '✨', description: 'Генеральная и поддерживающая уборка квартир, мытьё окон, химчистка' },
  { id: 'furniture', name: 'Сборка и ремонт мебели', icon: '🪑', description: 'Сборка шкафов, кухонь, кроватей, замена фурнитуры' },
  { id: 'it-help', name: 'Компьютерная помощь', icon: '💻', description: 'Настройка ПК и Wi-Fi, установка ОС, чистка и апгрейд ноутбуков' }
];

function createSeedData() {
  const users = [
    {
      id: 'user-cust-1',
      name: 'Айгерим Нурланова',
      email: 'customer@demo.kz',
      phone: '+7 701 555 12 34',
      city: 'Астана',
      role: 'customer',
      passwordHash: hashPassword('demo123'),
      createdAt: '2026-12-01T09:00:00.000Z'
    },
    {
      id: 'user-spec-1',
      name: 'Серик Касымов',
      email: 'master@demo.kz',
      phone: '+7 702 333 44 55',
      city: 'Астана',
      role: 'specialist',
      specialistId: 'spec-1',
      passwordHash: hashPassword('demo123'),
      createdAt: '2026-12-01T09:05:00.000Z'
    },
    {
      id: 'user-admin-1',
      name: 'Администратор платформы',
      email: 'admin@demo.kz',
      phone: '+7 700 100 00 01',
      city: 'Астана',
      role: 'admin',
      passwordHash: hashPassword('admin123'),
      createdAt: '2026-12-01T09:10:00.000Z'
    }
  ];

  const specialists = [
    {
      id: 'spec-1',
      name: 'Серик Касымов',
      category: 'plumbing',
      city: 'Астана',
      pricePerHour: 6500,
      experienceYears: 9,
      rating: 4.9,
      reviewsCount: 2,
      completedJobs: 148,
      verified: true,
      available: true,
      bio: 'Мастер-сантехник с 9-летним опытом. Гарантия на монтаж труб, инсталляций, счётчиков и котлов до 12 месяцев.',
      services: ['Замена смесителя', 'Устранение засоров', 'Установка бойлера', 'Разводка труб PEX']
    },
    {
      id: 'spec-2',
      name: 'Дмитрий Волков',
      category: 'electrical',
      city: 'Астана',
      pricePerHour: 7000,
      experienceYears: 11,
      rating: 4.9,
      reviewsCount: 1,
      completedJobs: 210,
      verified: true,
      available: true,
      bio: 'Сертифицированный электрик (4 группа допуска). Полная замена проводки, сборка электрощитов, тепловизионная диагностика.',
      services: ['Сборка электрощита', 'Поиск короткого замыкания', 'Установка розеток и люстр']
    },
    {
      id: 'spec-3',
      name: 'Ерлан Жумабаев',
      category: 'appliances',
      city: 'Алматы',
      pricePerHour: 8000,
      experienceYears: 8,
      rating: 4.8,
      reviewsCount: 1,
      completedJobs: 132,
      verified: true,
      available: true,
      bio: 'Ремонт стиральных машин, холодильников и духовых шкафов LG, Samsung, Bosch с выездом на дом и оригинальными запчастями.',
      services: ['Ремонт стиральных машин', 'Заправка и ремонт холодильников', 'Подключение посудомоек']
    },
    {
      id: 'spec-4',
      name: 'Мадина Сатпаева',
      category: 'cleaning',
      city: 'Астана',
      pricePerHour: 4500,
      experienceYears: 5,
      rating: 5.0,
      reviewsCount: 1,
      completedJobs: 96,
      verified: true,
      available: true,
      bio: 'Профессиональный эко-клининг квартир и домов гипоаллергенными средствами. Привожу собственный инвентарь и парогенератор.',
      services: ['Генеральная уборка', 'Уборка после ремонта', 'Мытьё окон и балконов']
    },
    {
      id: 'spec-5',
      name: 'Тимур Алимов',
      category: 'furniture',
      city: 'Алматы',
      pricePerHour: 5500,
      experienceYears: 7,
      rating: 4.7,
      reviewsCount: 1,
      completedJobs: 118,
      verified: true,
      available: true,
      bio: 'Аккуратная сборка корпусной и встроенной мебели, кухонь IKEA и на заказ. Профессиональный лазерный инструмент.',
      services: ['Сборка шкафов-купе', 'Монтаж кухонного гарнитура', 'Регулировка петель и доводчиков']
    },
    {
      id: 'spec-6',
      name: 'Алихан Бекетов',
      category: 'it-help',
      city: 'Астана',
      pricePerHour: 5000,
      experienceYears: 6,
      rating: 4.8,
      reviewsCount: 1,
      completedJobs: 87,
      verified: true,
      available: true,
      bio: 'Настройка домашних сетей Wi-Fi Mesh, установка Windows/macOS, замена термопасты, сборка и модернизация ПК.',
      services: ['Настройка роутера и Mesh', 'Установка ОС и драйверов', 'Чистка ноутбука от пыли']
    },
    {
      id: 'spec-7',
      name: 'Нурсултан Омаров',
      category: 'plumbing',
      city: 'Алматы',
      pricePerHour: 6000,
      experienceYears: 6,
      rating: 4.6,
      reviewsCount: 0,
      completedJobs: 64,
      verified: false,
      available: true,
      bio: 'Оперативный выезд по Алматы. Замена стояков, радиаторов отопления, подключение стиральных машин.',
      services: ['Замена радиаторов', 'Установка унитаза и раковины', 'Прочистка канализации']
    },
    {
      id: 'spec-8',
      name: 'Роман Ким',
      category: 'electrical',
      city: 'Шымкент',
      pricePerHour: 5500,
      experienceYears: 10,
      rating: 4.9,
      reviewsCount: 0,
      completedJobs: 175,
      verified: true,
      available: true,
      bio: 'Монтаж систем умного дома, стабилизаторов напряжения, тёплых полов и уличного освещения.',
      services: ['Монтаж тёплого пола', 'Установка стабилизатора', 'Подключение варочной панели']
    },
    {
      id: 'spec-9',
      name: 'Асель Ибраева',
      category: 'cleaning',
      city: 'Алматы',
      pricePerHour: 4800,
      experienceYears: 4,
      rating: 4.8,
      reviewsCount: 0,
      completedJobs: 53,
      verified: true,
      available: false,
      bio: 'Химчистка мягкой мебели, матрасов и ковров экстрактором Karcher, поддерживающая уборка.',
      services: ['Химчистка диванов', 'Поддерживающая уборка', 'Чистка кухонной техники']
    },
    {
      id: 'spec-10',
      name: 'Дамир Сулейменов',
      category: 'appliances',
      city: 'Караганда',
      pricePerHour: 6500,
      experienceYears: 12,
      rating: 4.9,
      reviewsCount: 0,
      completedJobs: 230,
      verified: true,
      available: true,
      bio: 'Диагностика модулей управления, заправка инверторных сплит-систем и ремонт водонагревателей.',
      services: ['Обслуживание кондиционеров', 'Ремонт холодильников', 'Замена ТЭНа']
    },
    {
      id: 'spec-11',
      name: 'Олег Тарасов',
      category: 'furniture',
      city: 'Караганда',
      pricePerHour: 5000,
      experienceYears: 5,
      rating: 4.5,
      reviewsCount: 0,
      completedJobs: 42,
      verified: false,
      available: true,
      bio: 'Сборка офисной и домашней мебели, ремонт выдвижных ящиков, навеска полок и зеркал.',
      services: ['Сборка кроватей и комодов', 'Навеска ТВ и полок', 'Ремонт диванных механизмов']
    },
    {
      id: 'spec-12',
      name: 'Бекзат Тулегенов',
      category: 'it-help',
      city: 'Шымкент',
      pricePerHour: 4500,
      experienceYears: 4,
      rating: 4.7,
      reviewsCount: 0,
      completedJobs: 49,
      verified: true,
      available: true,
      bio: 'Удаление вирусов, восстановление данных, настройка принтеров и систем видеонаблюдения.',
      services: ['Настройка видеонаблюдения', 'Восстановление данных', 'Удалённая поддержка']
    }
  ];

  const orders = [
    {
      id: 'ORD-1001',
      customerId: 'user-cust-1',
      customerName: 'Айгерим Нурланова',
      specialistId: 'spec-1',
      specialistName: 'Серик Касымов',
      category: 'plumbing',
      title: 'Замена кухонного смесителя и сифона',
      description: 'Подтекает старый смеситель на кухне, нужно установить новый (куплен) и обновить сифон.',
      city: 'Астана',
      address: 'ул. Достык 12, кв. 45',
      scheduledDate: '2026-12-10',
      budget: 13000,
      status: 'completed',
      reviewSubmitted: true,
      createdAt: '2026-12-09T10:00:00.000Z',
      updatedAt: '2026-12-10T15:30:00.000Z'
    },
    {
      id: 'ORD-1002',
      customerId: 'user-cust-1',
      customerName: 'Айгерим Нурланова',
      specialistId: 'spec-2',
      specialistName: 'Дмитрий Волков',
      category: 'electrical',
      title: 'Установка трёх розеток и бра в спальне',
      description: 'Нужно аккуратно установить двойную розетку и повесить настенное бра.',
      city: 'Астана',
      address: 'ул. Достык 12, кв. 45',
      scheduledDate: '2026-12-18',
      budget: 14000,
      status: 'accepted',
      reviewSubmitted: false,
      createdAt: '2026-12-16T11:20:00.000Z',
      updatedAt: '2026-12-16T12:00:00.000Z'
    },
    {
      id: 'ORD-1003',
      customerId: 'user-cust-1',
      customerName: 'Айгерим Нурланова',
      specialistId: null,
      specialistName: null,
      category: 'cleaning',
      title: 'Генеральная уборка двухкомнатной квартиры',
      description: 'Площадь 64 кв.м, требуется мытьё кухни, санузла и двух окон.',
      city: 'Астана',
      address: 'ул. Достык 12, кв. 45',
      scheduledDate: '2026-12-19',
      budget: 22000,
      status: 'new',
      reviewSubmitted: false,
      createdAt: '2026-12-17T08:30:00.000Z',
      updatedAt: '2026-12-17T08:30:00.000Z'
    }
  ];

  const reviews = [
    {
      id: 'REV-1',
      orderId: 'ORD-1001',
      specialistId: 'spec-1',
      authorName: 'Айгерим Нурланова',
      rating: 5,
      comment: 'Приехал вовремя, всё сделал аккуратно и быстро, проверил герметичность.',
      createdAt: '2026-12-10T16:00:00.000Z'
    },
    {
      id: 'REV-2',
      orderId: 'SEED-1',
      specialistId: 'spec-1',
      authorName: 'Даулет М.',
      rating: 4.8,
      comment: 'Отлично установил бойлер на 80 литров, всё объяснил по эксплуатации.',
      createdAt: '2026-12-03T14:00:00.000Z'
    },
    {
      id: 'REV-3',
      orderId: 'SEED-2',
      specialistId: 'spec-2',
      authorName: 'Елена К.',
      rating: 4.9,
      comment: 'Грамотно перебрал электрощиток, подписал каждый автомат.',
      createdAt: '2026-12-04T17:15:00.000Z'
    },
    {
      id: 'REV-4',
      orderId: 'SEED-3',
      specialistId: 'spec-3',
      authorName: 'Марат Т.',
      rating: 4.8,
      comment: 'Починил стиральную машину за один визит, цена как договаривались.',
      createdAt: '2026-12-05T12:10:00.000Z'
    },
    {
      id: 'REV-5',
      orderId: 'SEED-4',
      specialistId: 'spec-4',
      authorName: 'Камила А.',
      rating: 5,
      comment: 'Квартира после ремонта сияет, ни одной разводной полосы на окнах!',
      createdAt: '2026-12-06T18:00:00.000Z'
    },
    {
      id: 'REV-6',
      orderId: 'SEED-5',
      specialistId: 'spec-5',
      authorName: 'Игорь С.',
      rating: 4.7,
      comment: 'Собрал большой шкаф-купе без единого скола.',
      createdAt: '2026-12-07T15:40:00.000Z'
    },
    {
      id: 'REV-7',
      orderId: 'SEED-6',
      specialistId: 'spec-6',
      authorName: 'Жанна Р.',
      rating: 4.8,
      comment: 'Настроил Mesh Wi-Fi по всей квартире, сигнал стабильный.',
      createdAt: '2026-12-08T11:00:00.000Z'
    }
  ];

  return {
    categories: CATEGORIES,
    users,
    specialists,
    orders,
    reviews,
    counters: { order: 1003, user: 1, review: 7 }
  };
}

class JsonStore {
  constructor(dbPath) {
    this.dbPath = dbPath;
    this.data = this._loadOrSeed();
  }

  _loadOrSeed() {
    const dir = path.dirname(this.dbPath);
    fs.mkdirSync(dir, { recursive: true });
    if (fs.existsSync(this.dbPath)) {
      const raw = fs.readFileSync(this.dbPath, 'utf8');
      return JSON.parse(raw);
    }
    const seed = createSeedData();
    this._write(seed);
    return seed;
  }

  _write(payload) {
    fs.writeFileSync(this.dbPath, JSON.stringify(payload, null, 2), 'utf8');
  }

  save() {
    this._write(this.data);
  }
}

module.exports = {
  JsonStore,
  CATEGORIES
};
