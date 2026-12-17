// ============================================================
//   НАСТРОЙКА САЙТА
//   Меняй только этот файл — всё остальное подхватится само.
//   После правок сохрани файл и загрузи его в свой репозиторий.
// ============================================================
window.SITE = {

  // ---------- Основное ----------
  name: "VovanDoubleR",                       // твой ник (показывается крупно)
  username: "@kloustrophobia",                  // подпись под ником
  status: "zzz",                // плашка-статус
  online: false,                           // зелёная точка "онлайн" (false — серая)
  avatar: "https://vovandoublerr.s-ul.eu/vUDRjFU3",                             // "" — буквы ника; "avatar.jpg" — своя картинка
  title: "VovanDoubleR — обо мне",            // заголовок вкладки браузера
  description: "Личная страница VovanDoubleR: ссылки и музыка.",

  // ---------- Био и факты (необязательно; сейчас отключены — блок не показывается) ----------
  // Хочешь вернуть описание профиля — раскомментируй и заполни:
  // bio: [
  //   "Привет! Я — VovanDoubleR. Здесь коротко обо мне.",
  //   "Второй абзац — если нужен."
  // ],
  // facts: [
  //   ["Город", "твой город"],
  //   ["Любимая игра", "osu!"]
  // ],

  // ---------- Ссылки (показываются карточками в разделе «Ссылки») ----------
  links: [
    { label: "Telegram", handle: "@nickname",    href: "https://t.me/kloustrophobia",                         icon: "✈️" },
    { label: "Discord",  handle: "nickname",     href: "https://discord.com/users/1452031003228110902",  icon: "💬" },
    { label: "osu!",     handle: "мой профиль",  href: "https://osu.ppy.sh/users/37715735",                    icon: "🎯" },
    { label: "Spotify",  handle: "мой профиль",  href: "https://open.spotify.com/user/31hikgoxe7v7da5b66h5srdhxbsa", icon: "🎧" },
  ],

  // ---------- Музыка ----------
  // Трек можно указать ссылкой ИЛИ файлом в папке music/:
  //   src: "https://example.com/song.mp3"                    // прямая ссылка на аудиофайл
  //   src: "https://drive.google.com/file/d/ID/view"         // Google Drive (доступ «всем по ссылке»)
  //   src: "https://github.com/ЮЗЕР/РЕПО/blob/main/song.mp3" // GitHub
  //   src: "music/song.mp3"                                  // файл в папке music/
  // Можно и просто строкой: "https://example.com/song.mp3"
  //
  // Необязательные поля трека:
  //   cover — обложка в плеере: ссылка на картинку или файл ("covers/cover.jpg")
  //   lrc   — текст песни с таймингами: путь/ссылка на .lrc файл ("lyrics/song.lrc")
  //           или сам текст LRC прямо в кавычках (метки вида [00:12.50])
  tracks: [
    {
      title: "im afraid of dying",
      artist: "feelslikehome",
      src: "https://vovandoublerr.s-ul.eu/MWuTlbKz",
      cover: "covers/im-afraid-of-dying.jpg",
      lrc: "lyrics/imafraidofdying.lrc"
      // Ссылка на .lrc с s-ul.eu не подходит: файлообменник не отдаёт CORS-заголовок,
      // поэтому текст берётся из локального файла lyrics/imafraidofdying.lrc.
      // Обложка сохранена локально в covers/ с твоей ссылки s-ul.eu.
    }
  ],

  // ---------- Подвал ----------
  footer: "larp"
};
