import { DEFAULT_TASK_MESSAGE } from './taskMessage';
import { DEFAULT_TEST_MESSAGE } from './testMessage';
import type { Crosspost } from './crosspost';
import type { Completion } from './resultMode';
import { clientResultPath, recordRef } from './resultLinks';
import type { PermanentRule } from './taskValues';
import { GROUP_MESSAGES } from './groupMessages';

export interface Message {
  id: string;
  from: 'me' | 'them';
  text: string;
  time: string;
  /** Статус исходящего; у старых сообщений считается «прочитано» */
  status?: 'sending' | 'sent' | 'read';
  /** Закреплено в чате: плашка под шапкой ведёт к сообщению */
  pinned?: boolean;
  /** Ответ на сообщение с этим id */
  replyTo?: string;
  /** Карточка теста (id из библиотеки): аватарка, название, подпись и кнопка под сообщением */
  test?: string;
  /** Присланное задание (id из TASK_LIBRARY): карточка как у теста; кнопка «Настройки задания» (отправлено вами), «Пройти» (себе) или «Посмотреть» (выполнено) */
  task?: string;
  /** С какими настройками задание отправлено клиенту или себе */
  taskOptions?: SentTaskOptions;
  /** Номер записи постоянного задания: карточка выполненного получает подпись «Запись задания» */
  record?: number;
  /** Карточка назначения, к которой относится запись. */
  assignment?: string;
  /** Время создания сообщения. У старых сообщений может отсутствовать. */
  createdAt?: number;
  assignmentClosed?: boolean;
  /** Подпись карточки: «Отправленный тест» (у отправленного вами кнопка «Настройки теста») или «Присланный тест» (отправленный себе) или «Пройденный тест» (кнопка «Посмотреть»); без значения — присланный */
  testKind?: 'sent' | 'passed';
  /** С какими настройками тест отправлен клиенту; у старых сообщений нет, тогда считаются настройки по умолчанию */
  testOptions?: SentTestOptions;
  /** Тест отправлен самому себе (в «Избранное»): вместо «Настройки теста» у карточки кнопка «Пройти» */
  toSelf?: boolean;
  /** Реакция собеседника на ваше сообщение (эмодзи) */
  theirReaction?: string;
  /** Картинка в сообщении (адрес в памяти): пересланное фото */
  image?: string;
  /** Файл в сообщении: название, размер в байтах, адрес в памяти */
  file?: { audio?: boolean; name: string; size: number; url: string };
  /** Ваша реакция на сообщение (эмодзи) */
  reaction?: string;
  /** Сообщение переслано: от кого («Вы» или имя собеседника) */
  forwarded?: string;
  /** Кнопки под пузырём, как у ботов в Telegram */
  buttons?: MessageButton[];
  /** В группе: кто написал (id контакта); у ваших сообщений поля нет */
  author?: string;
  /** Служебная запись («Вы создали группу», «Анна добавила Игоря»): по центру, без пузыря */
  service?: boolean;
  /** Пост канала: сколько раз просмотрен */
  views?: number;
  /** Пост канала: подпись автора (если в канале включены подписи) */
  signature?: string;
  /** Реакции других участников группы или канала: эмодзи → сколько человек поставили */
  counts?: Record<string, number>;
  /** Сообщение изменено после отправки */
  edited?: boolean;
  versions?: { text: string; changedAt: number }[];
  /** Свой пост канала, который уходит (или ушёл) ещё и в Telegram или ВКонтакте: состояние по каждой сети (data/integrations.ts) */
  crossposts?: Crosspost[];
}

/** Настройки, с которыми тест ушёл клиенту (то, что стояло на экране «Настройка теста» в момент отправки) */
export interface SentTestOptions extends Completion {
  blind: boolean;
  saveBlank: boolean;
  /** Вопросы клиенту идут в случайном порядке; у старых сообщений поля нет — порядок обычный */
  shuffle?: boolean;
  /** Название слепого теста для клиента («Тест №131020261007»): номер задан при отправке; у старых сообщений его нет */
  blindTitle?: string;
  /** Форма бланка, если у теста их несколько */
  form?: string;
}

/** Настройки по умолчанию: как на экране «Настройка теста» до того, как их тронули */
export const DEFAULT_SENT_OPTIONS: SentTestOptions = { blind: true, result: 'thanks', saveBlank: true };

/** Настройки, с которыми задание ушло клиенту (то, что стояло на экране «Настройка задания» в момент отправки) */
export interface SentTaskOptions {
  completionText?: string;
  /** Форма бланка, если у задания их несколько; у дневника и планов это число записей */
  form?: string;
  /** Как называется выбор формы («Количество записей»); без названия — «Форма бланка» */
  formLabel?: string;
  /** Клиент может дописать комментарий */
  comment: boolean;
  /** Клиент отмечает самочувствие по шкале */
  state: boolean;
  /** Показывать примеры ответов. У прежних назначений примеры включены. */
  examples?: boolean;
  singlePage?: boolean;
  /** Срок выполнения: «Без срока», «Сутки», «3 дня», «Неделя»; у постоянного задания срока нет */
  deadline: string;
  /** Напомнить, если не выполнено */
  remind: boolean;
  /** Сообщение клиенту без строки про срок; пустое, если оно выключено */
  note: string;
  /** Правило постоянного задания (клиент выполняет его не один раз); у обычного задания нет */
  permanent?: PermanentRule;
}

export interface MessageButton {
  label: string;
  /** Адрес внутри приложения (hash-маршрут без «#»), например «/chat/favorites/result/r1» */
  href: string;
}

export interface MessageGroup {
  /** Календарная дата или подпись из демонстрационной переписки */
  label: string;
  messages: Message[];
}

// Тестовая переписка с Максимом, как в макете. Переносы строк («\n») повторяют
// переносы из макета; в рабочем приложении текст будет переноситься сам.
export const MESSAGES: Record<string, MessageGroup[]> = {
  ...GROUP_MESSAGES,
  maxim: [
    {
      label: '3 сентября, чт',
      messages: [
        { id: 'h1', from: 'them', text: 'Здравствуйте. Я хотел бы попробовать психоанализ, потому что в последнее время постоянно чувствую, что делаю что-то не так.', time: '14:08' },
        { id: 'h2', from: 'me', text: 'Здравствуйте, Максим. Расскажите, что происходит.', time: '14:10' },
        { id: 'h3', from: 'them', text: 'Сложно объяснить. Вроде бы объективно всё нормально. Работа есть, я нормально зарабатываю, проблем каких-то серьёзных нет. Но внутри постоянно ощущение, что недостаточно хорошо.', time: '14:14' },
        { id: 'h4', from: 'me', text: 'Недостаточно хорошо для кого?', time: '14:16' },
        { id: 'h5', from: 'them', text: 'Наверное, для всех. Для начальства, для родителей, для девушки. Даже для самого себя.', time: '14:19' },
        { id: 'h6', from: 'me', text: 'Вы сказали «для всех». Что меняется, если говорить о себе отдельно от этих людей?', time: '14:21' },
        { id: 'h7', from: 'them', text: 'Не знаю. Наверное, в этом и проблема.', time: '14:24' },
      ],
    },
    {
      label: '4 сентября, пт',
      messages: [
        { id: 'h8', from: 'them', text: 'Сегодня начальник посмотрел мой проект и сказал только: «Давай ещё раз обсудим завтра».', time: '18:31' },
        { id: 'h9', from: 'them', text: 'И всё. Но я уже полдня думаю, что он решил, что я некомпетентный.', time: '18:32' },
        { id: 't-phq9-sent', from: 'me', text: DEFAULT_TEST_MESSAGE, time: '18:42', test: 'phq9', testKind: 'sent' },
        { id: 'h10', from: 'me', text: 'Что именно он сказал о вас?', time: '19:05' },
        { id: 'h11', from: 'them', text: 'Ничего.', time: '19:07' },
        { id: 'h12', from: 'me', text: 'Тем не менее вы уже знаете, что он о вас думает.', time: '19:08' },
        { id: 'h13', from: 'them', text: 'Получается, да.', time: '19:11' },
        { id: 'h14', from: 'them', text: 'Я постоянно так делаю. Пытаюсь угадать, что человек думает обо мне.', time: '19:13' },
        { id: 't-phq9-done', from: 'them', text: 'Максим заполнил опросник депрессивного состояния «PHQ-9»', time: '21:22', test: 'phq9', testKind: 'passed', buttons: [{ label: 'Посмотреть', href: clientResultPath('maxim', 'phq9') }] },
      ],
    },
    {
      label: '5 сентября, сб',
      messages: [
        { id: 't-gad7-sent', from: 'me', text: DEFAULT_TEST_MESSAGE, time: '10:08', test: 'gad7', testKind: 'sent' },
        { id: 't-gad7-done', from: 'them', text: 'Максим заполнил опросник генерализованного тревожного расстройства «GAD-7»', time: '19:08', test: 'gad7', testKind: 'passed', buttons: [{ label: 'Посмотреть', href: clientResultPath('maxim', 'gad7') }] },
      ],
    },
    {
      label: '6 сентября, вс',
      messages: [
        { id: 'h15', from: 'them', text: 'Я поймал себя на том, что перед отправкой сообщения вам несколько раз перечитываю его, чтобы не написать что-нибудь глупое.', time: '12:20' },
      ],
    },
    {
      label: '7 сентября, пн',
      messages: [
        { id: 't-rses-sent', from: 'me', text: DEFAULT_TEST_MESSAGE, time: '09:31', test: 'rses', testKind: 'sent' },
        { id: 't-rses-done', from: 'them', text: 'Максим заполнил опросник самоуважения Розенберга «RSES»', time: '20:51', test: 'rses', testKind: 'passed', buttons: [{ label: 'Посмотреть', href: clientResultPath('maxim', 'rses') }] },
        { id: 'h16', from: 'them', text: 'Прошёл тест, который вы рекомендовали.', time: '20:53' },
        { id: 'h17', from: 'me', text: 'Что вы почувствовали, когда увидели результат?', time: '20:56' },
        { id: 'h18', from: 'them', text: 'Первое — захотелось понять, нормальный ли он.', time: '20:58' },
        { id: 'h19', from: 'me', text: 'Нормальный?', time: '21:01' },
        { id: 'h20', from: 'them', text: 'Да.', time: '21:02' },
        { id: 'h21', from: 'them', text: 'Хотя странно. Я ведь вроде проходил его, чтобы понять себя.', time: '21:05' },
        { id: 'h22', from: 'them', text: 'А сразу начал думать, правильно ли я его прошёл.', time: '21:06' },
      ],
    },
    {
      label: '9 сентября, ср',
      messages: [
        { id: 't-5pfq-sent', from: 'me', text: DEFAULT_TEST_MESSAGE, time: '12:15', test: '5pfq', testKind: 'sent' },
        { id: 't-5pfq-done', from: 'them', text: 'Максим заполнил пятифакторный опросник личности «5PFQ»', time: '22:14', test: '5pfq', testKind: 'passed', buttons: [{ label: 'Посмотреть', href: clientResultPath('maxim', '5pfq') }] },
      ],
    },
    {
      label: '10 сентября, чт',
      messages: [
        { id: 'h23', from: 'them', text: 'Сегодня был сон.', time: '20:18' },
        { id: 'h24', from: 'me', text: 'Расскажите.', time: '20:20' },
        { id: 'h25', from: 'them', text: 'Я стою в школе возле доски. Передо мной какой-то тест, но я не знаю, что писать. Все остальные уже закончили.', time: '20:24' },
        { id: 'h26', from: 'them', text: 'Мама сидит сзади, а я всё время думаю, что она сейчас скажет, если я напишу неправильно.', time: '20:26' },
        { id: 'h27', from: 'me', text: 'Что вы чувствуете во сне?', time: '20:29' },
        { id: 'h28', from: 'them', text: 'Стыд. И злость.', time: '20:31' },
        { id: 'h29', from: 'them', text: 'Самое странное — я злюсь не на маму, а на себя.', time: '20:34' },
      ],
    },
    {
      label: '11 сентября, пт',
      messages: [
        { id: 't-scl90-sent', from: 'me', text: DEFAULT_TEST_MESSAGE, time: '11:04', test: 'scl90', testKind: 'sent' },
        { id: 'h30', from: 'them', text: 'Сегодня получил хорошую обратную связь на работе, но вместо радости подумал: «А вдруг он просто хотел меня поддержать?»', time: '15:10' },
        { id: 't-scl90-done', from: 'them', text: 'Максим заполнил симптоматический опросник «SCL-90»', time: '20:53', test: 'scl90', testKind: 'passed', buttons: [{ label: 'Посмотреть', href: clientResultPath('maxim', 'scl90') }] },
      ],
    },
    {
      label: '13 сентября, вс',
      messages: [
        { id: 'h31', from: 'them', text: 'Сделал задание про выбор.', time: '23:12' },
        { id: 'h32', from: 'me', text: 'Что было самым сложным?', time: '23:15' },
        { id: 'h33', from: 'them', text: 'Ответить на вопрос, чего я хочу.', time: '23:17' },
        { id: 'h34', from: 'them', text: 'Я написал семь вариантов, потом пять удалил.', time: '23:18' },
        { id: 'h35', from: 'them', text: 'Потому что они показались глупыми.', time: '23:20' },
        { id: 'h36', from: 'me', text: 'Кому?', time: '23:24', replyTo: 'h34' },
        { id: 'h37', from: 'them', text: 'Вот это меня раздражает.', time: '23:27' },
        { id: 'h38', from: 'them', text: 'Даже когда вас нет рядом, я всё равно думаю, что кто-то оценивает мой ответ.', time: '23:28' },
      ],
    },
    {
      label: '14 сентября, пн',
      messages: [
        { id: 't-bdi-sent', from: 'me', text: DEFAULT_TEST_MESSAGE, time: '10:05', test: 'bdi', testKind: 'sent' },
        { id: 't-bdi-done', from: 'them', text: 'Максим заполнил шкалу депрессии А. Бека «BDI»', time: '19:41', test: 'bdi', testKind: 'passed', buttons: [{ label: 'Посмотреть', href: clientResultPath('maxim', 'bdi') }] },
      ],
    },
    {
      label: '15 сентября, вт',
      messages: [
        { id: 'h39', from: 'them', text: 'Мне кажется, я постоянно жду какого-то окончательного подтверждения, что со мной всё в порядке.', time: '13:40' },
      ],
    },
    {
      label: '17 сентября, чт',
      messages: [
        { id: 'h40', from: 'them', text: 'Кажется, я злюсь на вас.', time: '18:44' },
        { id: 'h41', from: 'me', text: 'Можете рассказать почему?', time: '18:47' },
        { id: 'h42', from: 'them', text: 'Потому что вы иногда молчите.', time: '18:52' },
        { id: 'h43', from: 'them', text: 'Мне приходится самому продолжать.', time: '18:54' },
        { id: 'h44', from: 'them', text: 'Я не понимаю, правильно ли я вообще всё это делаю.', time: '18:57' },
        { id: 'h45', from: 'me', text: 'Что вы хотите от меня в этот момент?', time: '19:02' },
        { id: 'h46', from: 'them', text: 'Чтобы вы сказали, что я делаю всё правильно.', time: '19:05' },
        { id: 'h47', from: 'them', text: 'И, кажется, я сам сейчас ответил на ваш вопрос.', time: '19:08' },
      ],
    },
    {
      label: '19 сентября, сб',
      messages: [
        { id: 'h48', from: 'them', text: 'Нашел фразу, которую мама часто говорила.', time: '21:41' },
        { id: 'h49', from: 'them', text: '«Не позорься и постарайся лучше».', time: '21:42' },
        { id: 'h50', from: 'them', text: 'Я сначала думал, что это вообще ничего особенного.', time: '21:44' },
        { id: 'h51', from: 'them', text: 'А потом понял, сколько раз слышал её перед контрольными, выступлениями, соревнованиями.', time: '21:48' },
        { id: 'h52', from: 'them', text: 'И сейчас у меня почти то же самое в голове.', time: '21:50' },
        { id: 'h53', from: 'them', text: 'Только мама уже ничего не говорит.', time: '21:51' },
      ],
    },
    {
      label: '21 сентября, пн',
      messages: [
        { id: 't-smol-sent', from: 'me', text: DEFAULT_TEST_MESSAGE, time: '11:20', test: 'smol', testKind: 'sent' },
        { id: 't-smol-done', from: 'them', text: 'Максим заполнил сокращённый многофакторный опросник личности «СМОЛ»', time: '20:36', test: 'smol', testKind: 'passed', buttons: [{ label: 'Посмотреть', href: clientResultPath('maxim', 'smol') }] },
      ],
    },
    {
      label: '22 сентября, вт',
      messages: [
        { id: 'h54', from: 'them', text: 'Иногда я думаю, что если кто-то скажет мне, что я хороший, мне станет легче. Но ненадолго.', time: '14:25' },
      ],
    },
    {
      label: '24 сентября, чт',
      messages: [
        { id: 'h55', from: 'them', text: 'Сегодня на работе отказался доделывать презентацию после шести.', time: '16:32' },
        { id: 'h56', from: 'them', text: 'Раньше бы остался.', time: '16:34' },
        { id: 'h57', from: 'me', text: 'Что вы почувствовали?', time: '16:36' },
        { id: 'h58', from: 'them', text: 'Сначала свободу.', time: '16:39' },
        { id: 'h59', from: 'them', text: 'Потом чувство вины.', time: '16:40' },
        { id: 'h60', from: 'them', text: 'Потом подумал, что начальник теперь считает меня безответственным.', time: '16:42' },
        { id: 'h61', from: 'me', text: 'И что для вас значит быть безответственным?', time: '16:44', replyTo: 'h60' },
        { id: 'h62', from: 'them', text: 'Не быть хорошим.', time: '16:47' },
      ],
    },
    {
      label: '27 сентября, вс',
      messages: [
        { id: 'h63', from: 'them', text: 'Сделал задание «Если никто не узнает».', time: '21:03' },
        { id: 'h64', from: 'me', text: 'Что получилось?', time: '21:06' },
        { id: 'h65', from: 'them', text: 'Я бы взял несколько дней выходных, уехал один за город и не отвечал на рабочие сообщения.', time: '21:09' },
        { id: 'h66', from: 'them', text: 'Ещё написал: «Мне не нужно было бы никому объяснять, почему я это делаю».', time: '21:11' },
        { id: 'h67', from: 'me', text: 'Что вы почувствовали, когда это написали?', time: '21:13' },
        { id: 'h68', from: 'them', text: 'Что мне это нравится.', time: '21:15' },
        { id: 'h69', from: 'them', text: 'Причем нравится именно мне.', time: '21:17' },
        { id: 'h70', from: 'them', text: 'Очень непривычное ощущение.', time: '21:20' },
      ],
    },
    {
      label: '29 сентября, вт',
      messages: [
        { id: 'h71', from: 'them', text: 'Странно, но после задания я впервые за долгое время просто купил билет и поехал один гулять. Никому ничего не объяснял.', time: '17:15' },
      ],
    },
    {
      label: '1 октября, чт',
      messages: [
        { id: 'h72', from: 'them', text: 'Сегодня впервые подумал: может быть, я вообще не знаю, чего хочу, потому что всё время пытаюсь понять, чего хотят от меня.', time: '22:16' },
        { id: 'h73', from: 'me', text: 'Когда вы это произносите, что меняется?', time: '22:20' },
        { id: 'h74', from: 'them', text: 'Как будто становится страшнее.', time: '22:23' },
        { id: 'h75', from: 'them', text: 'Потому что тогда никто не скажет, что правильно.', time: '22:24' },
        { id: 'h76', from: 'them', text: 'И одновременно легче.', time: '22:27' },
      ],
    },
    {
      label: '4 октября, вс',
      messages: [
        { id: 'h77', from: 'them', text: 'Поссорился с девушкой.', time: '11:38' },
        { id: 'h78', from: 'me', text: 'Что произошло?', time: '11:40' },
        { id: 'h79', from: 'them', text: 'Она сказала, что я постоянно стараюсь угодить ей, а потом злюсь, что она слишком много от меня хочет.', time: '11:43' },
        { id: 'h80', from: 'them', text: 'Меня это сначала разозлило.', time: '11:45' },
        { id: 'h81', from: 'them', text: 'Но потом я понял, что она почти слово в слово описала то, что я делаю.', time: '11:47' },
        { id: 'h82', from: 'them', text: 'Я сначала делаю всё, что, как мне кажется, ей нужно.', time: '11:50' },
        { id: 'h83', from: 'them', text: 'А потом злюсь, что от меня слишком много требуют.', time: '11:51' },
        { id: 'h84', from: 'them', text: 'И ухожу.', time: '11:54' },
      ],
    },
    {
      label: '5 октября, пн',
      messages: [
        { id: 'h85', from: 'them', text: 'Раньше мне было важно получить от вас правильный ответ. Сейчас я начинаю замечать, как сильно мне вообще нужен этот «правильный ответ».', time: '13:05' },
        {
          id: 't-smer-sent',
          from: 'me',
          createdAt: new Date(2026, 9, 5, 18, 20).getTime(),
          text: DEFAULT_TASK_MESSAGE,
          time: '18:20',
          task: 'smer',
          testKind: 'sent',
          taskOptions: {
            form: '1',
            formLabel: 'Количество записей',
            comment: true,
            state: true,
            deadline: 'Без срока',
            remind: false,
            note: DEFAULT_TASK_MESSAGE,
            permanent: { limit: 10 },
          },
        },
      ],
    },
    {
      label: '6 октября, вт',
      messages: [
        {
          id: 't-smer-r1',
          from: 'them',
          text: 'Максим добавил запись 1 в психологическое задание «Дневник СМЭР»',
          time: '22:40',
          task: 'smer',
          testKind: 'passed',
          record: 1,
          assignment: 't-smer-sent',
          createdAt: new Date(2026, 9, 6, 22, 40).getTime(),
          buttons: [{ label: 'Посмотреть', href: clientResultPath('maxim', recordRef('smer', 1)) }],
        },
      ],
    },
    {
      label: '7 октября, ср',
      messages: [
        {
          id: 't-smer-r2',
          from: 'them',
          text: 'Максим добавил запись 2 в психологическое задание «Дневник СМЭР»',
          time: '21:15',
          task: 'smer',
          testKind: 'passed',
          record: 2,
          assignment: 't-smer-sent',
          createdAt: new Date(2026, 9, 7, 21, 15).getTime(),
          buttons: [{ label: 'Посмотреть', href: clientResultPath('maxim', recordRef('smer', 2)) }],
        },
      ],
    },
    {
      label: '8 октября, чт',
      messages: [
        { id: 'h86', from: 'them', text: 'Сегодня записал одну фразу:\n«Если я перестану стараться быть правильным, я вообще не понимаю, кто я».', time: '19:02' },
        { id: 'h87', from: 'me', text: 'Как она вам звучит?', time: '19:05', replyTo: 'h86' },
        { id: 'h88', from: 'them', text: 'Как будто это не жалоба.', time: '19:08' },
        { id: 'h89', from: 'them', text: 'Скорее вопрос.', time: '19:10' },
        { id: 'h90', from: 'them', text: 'Раньше я хотел понять, как перестать тревожиться.', time: '19:12' },
        { id: 'h91', from: 'them', text: 'А сейчас мне почему-то интереснее понять, зачем мне вообще так важно быть правильным.', time: '19:15' },
        { id: 'h92', from: 'me', text: 'Возможно, это уже другой вопрос.', time: '19:18' },
        { id: 'h93', from: 'them', text: 'Да.', time: '19:20' },
        { id: 'h94', from: 'them', text: 'И он почему-то намного интереснее первого.', time: '19:21' },
      ],
    },
    {
      label: '9 октября, пт',
      messages: [
        { id: 't-itt-sent', from: 'me', text: DEFAULT_TEST_MESSAGE, time: '09:30', test: 'itt', testKind: 'sent' },
        {
          id: 't-evidence-assigned',
          from: 'me',
          text: DEFAULT_TASK_MESSAGE,
          time: '09:50',
          task: 'evidence',
          testKind: 'sent',
          createdAt: new Date(2026, 9, 9, 9, 50).getTime(),
          taskOptions: { comment: true, state: true, deadline: 'Без срока', remind: false, note: DEFAULT_TASK_MESSAGE, permanent: {} },
        },
        { id: '1', from: 'them', text: 'Доброго вечера!', time: '17:00' },
        { id: '2', from: 'me', text: 'И вам доброго. Вы что-то хотели спросить?', time: '17:00' },
        { id: '3', from: 'them', text: 'Да :)', time: '17:00' },
        { id: '4', from: 'them', text: 'Завтрашний сеанс в силе?', time: '17:00' },
        { id: '5', from: 'me', text: 'Да, всё верно.', time: '17:00' },
        {
          id: '6',
          from: 'me',
          text: 'Напомню: сеанс состоится\n21.04, в 18:00. Кабинет №91.',
          time: '17:00',
        },
      ],
    },
  ],
};
