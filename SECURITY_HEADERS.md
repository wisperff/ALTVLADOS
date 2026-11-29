# Заголовки безопасности статического экспорта

`output: 'export'` создаёт файлы, а не Next.js-сервер. Настройка `headers()` в Next config не задаст HTTP-заголовки этим файлам. После `next build` команда `node scripts/generate-security-headers.mjs` создаёт в `out/`:

- `_headers` — готовое правило `/*` для статических ресурсов Cloudflare Pages / Netlify;
- `security-headers.json` — версия 1: `headers` содержит точные HTTP-заголовки; `routes` перечисляет каждый HTML, его SHA-256 и найденные inline scripts/styles; `scriptHashes` / `styleHashes` содержат общую разрешённую совокупность хешей;
- `security-headers.nginx.conf` — готовые `add_header ... always;` из того же manifest.

Заголовки применяются ко всем ответам, включая 404 и файлы `_next/`. Шаблон `/*` не зависит от `basePath`: он подходит для корня, `/ALTVLADOS` и вложенного префикса. При размещении нескольких приложений на одном домене ограничьте правило URL-префиксом именно этого сайта.

## CSP и ранняя тема

`layout.tsx` вставляет через `dangerouslySetInnerHTML` только импортированную статическую строку `themeBootstrap`, без пользовательского HTML, параметров URL или интерполяции контента. Она должна выполняться до гидратации, чтобы выбрать палитру без вспышки другой темы. Менять её на непроверенный HTML нельзя.

Генератор читает **готовые HTML**, а не исходный TypeScript. Он хеширует непустые тела **всех** inline `<script>`: раннюю тему, bootstrap Next.js и `self.__next_f.push(...)` App Router, в том числе в 404/других маршрутах. Только хеша темы недостаточно для гидратации Next.js. Консервативно учитываются и скриптовые data blocks; содержимое manifest не копирует сами payloads.

Перед SHA-256 применяются правила HTML для переводов строк: CRLF и одиночный CR превращаются в LF. Внутренний текст script не HTML-entity-декодируется и не обрезается; хешируются UTF-8 байты с исходными пробелами. Некорректный UTF-8/NUL, незакрытые теги, legacy script-escaped markup и scripts/styles внутри SVG/MathML останавливают генерацию, а не получают предположительный хеш. Обычный JavaScript дополнительно компилируется для проверки синтаксиса **без выполнения**.

`script-src` разрешает `'self'`, точные хеши и одобренные SDK loader URLs. В нём нет `'unsafe-inline'`, `'unsafe-eval'` или `'strict-dynamic'`. Inline обработчики событий запрещены через `script-src-attr 'none'` и проверку HTML. `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'` и `X-Frame-Options: DENY` запрещают плагины и встраивание самого сайта.

CSS-файлы, изображения и шрифты размещены локально; `img-src 'self'` не разрешает `data:` или внешние изображения. Inline `<style>`, если появятся в экспорте, разрешаются только собственными хешами. Исключение `style-src-attr 'unsafe-inline'` оставлено намеренно: React/Reveal/Image и CSS custom properties используют атрибуты `style`. Оно не разрешает inline JavaScript или произвольные `<style>`. Политика рассчитана на современные браузеры с поддержкой CSP3.

Зерно из `public/images/noise.svg` подключено относительным CSS URL. Next.js выпускает отдельный `_next/static/media/noise.<hash>.svg`; ссылка из итогового CSS сохраняет правильный `basePath` в корне и Pages-сборке. Для этого эффекта не требуется разрешать `data:` в `img-src`.

Звук ковра в футере синтезируется локально через Web Audio: `AudioContext` и осцилляторы не загружают аудиофайлы и не используют микрофон. Поэтому `microphone=()` сохраняется; расширять `connect-src`/`worker-src` или добавлять `media-src` с `blob:`/`data:` не требуется. Возобновление аудиоконтекста остаётся под управлением пользовательского действия и политики autoplay браузера.

Проверки без новой сборки:

```sh
node scripts/generate-security-headers.mjs --self-test
node scripts/generate-security-headers.mjs --check
```

Проверка другого каталога экспорта: `node scripts/generate-security-headers.mjs --out /path/to/export --check`. Параметр `--rules` позволяет явно выбрать файл правил для отдельной проверочной фикстуры. При одинаковых входных файлах результат побайтно воспроизводим; timestamps в manifest нет. При изменении HTML, build ID, скрипта темы или JSON правил обязательно генерируйте заголовки заново и публикуйте их **вместе с тем же экспортом**.

Актуальный хеш темы, без копирования устаревающего значения в документацию:

```sh
node -e "const m=require('./out/security-headers.json'); console.log([...new Set(m.routes.flatMap(r=>r.inlineScripts.filter(s=>s.id==='theme-bootstrap').map(s=>s.hash)))].join('\n'))"
```

## Билетный оператор и Payment API

Единственный список доверенных хостов — `src/data/ticket-origins.json`, разделённый по операторам. `frameSrc` определяет `frame-src` и делегирование `payment`; `scriptSrc` вместе с `scriptPaths` даёт точные CSP URL начальных loader-скриптов. `connect-src` разрешает только собственный origin и эти одобренные origin операторов. Новый хост не следует отдельно дописывать в сгенерированный CSP.

`Permissions-Policy` отключает camera, microphone, geolocation и usb. Для оплаты используется `payment=(self "одобренные frame origins")`, а не `payment=()`: разрешение `allow="payment"` у iframe сохранено. Wildcard вида `https://*.operator.example` не включает apex; apex при необходимости задаётся отдельной записью. Заголовок лишь разрешает возможность API, он не создаёт оплату и не подтверждает успешность транзакции.

В текущем demo-режиме нет действующего платёжного iframe, списаний и передачи платёжных данных. **Перед live** необходимо:

1. Получить у оператора настоящий tenant/widget URL, договорные настройки и loader URL. По возможности заменить широкие tenant wildcards в JSON точными origin конкретной площадки; не угадывать merchant/tenant/payment domains.
2. Проверить совпадение runtime whitelist и сгенерированного CSP, включая точный loader path. После изменения JSON пересобрать и перепубликовать экспорт с новыми заголовками.
3. Проверить реальный widget Network, CSP violations, вложенные iframe, СБП/карты и 3DS на целевом HTTPS-домене и нужных устройствах. Loader может загружать дополнительные зависимости с других origin/path; текущий whitelist начального SDK не является аудитом всей цепочки оплаты.
4. Если нужны дополнительные источники, подтвердить их по документации/реальной интеграции и расширить единый конфиг/генератор адресно. Не добавлять `*`, `unsafe-eval` или script `'unsafe-inline'` для подавления ошибок. Платёжный провайдер управляет CSP своих cross-origin iframe; его вложенные политики и разрешения тоже требуют проверки.

## Cloudflare Pages / Netlify

Укажите `out` как publish/output directory и сохраните сгенерированный `_headers` в его корне. Никакого CSP `<meta>` добавлять не нужно. Для Cloudflare Pages `_headers` действует на static asset responses; собственные Functions/Workers должны применять `manifest.headers` сами. Для Netlify проверьте, что нет конфликтующего CSP в UI или другом config. Несколько разных CSP действуют одновременно и могут непреднамеренно блокировать приложение.

Cloudflare Pages ограничивает **каждую целую строку** `_headers` 2000 символами. Генератор проверяет этот предел и останавливается при превышении; не разбивайте один `script-src` по повторяющимся CSP-заголовкам — это меняет семантику на пересечение политик. При росте числа маршрутов нужны проверенные route-specific policies или серверная доставка (например, Pages Functions/Nginx), а не обрезание хешей. Официальные ограничения: [Cloudflare Headers](https://developers.cloudflare.com/pages/configuration/headers/) и [Pages Limits](https://developers.cloudflare.com/pages/platform/limits/).

Отключите HTML/inline-JS переписывание на CDN: Auto Minify/Rocket Loader, постобработку inline scripts и сторонние HTML-инъекции. Обычное gzip/Brotli-сжатие не меняет хешируемый текст после декодирования и не требует новых хешей. После публикации проверьте реальные response headers (`curl -I https://your-domain/` и неизвестный 404 URL) и гидратацию/тему/меню/билеты в браузере без CSP bypass.

## Nginx

Разместите содержимое `out/` в корне сайта, например `/srv/altzavod/out`, и включите **сгенерированный** snippet в HTTPS `server`:

```nginx
server {
    listen 443 ssl;
    server_name example.com;
    # Здесь должны быть реальные ssl_certificate / ssl_certificate_key.
    root /srv/altzavod/out;
    include /etc/nginx/mime.types;
    include /srv/altzavod/out/security-headers.nginx.conf;

    location / {
        try_files $uri $uri/ =404;
    }
    error_page 404 /404.html;
}
```

Для Pages-сборки `/ALTVLADOS` сохраните этот путь на сервере: скопируйте `out/*` в `/srv/www/ALTVLADOS/`, задайте `root /srv/www`, включите `/srv/www/ALTVLADOS/security-headers.nginx.conf` и используйте `location /ALTVLADOS/` / `error_page 404 /ALTVLADOS/404.html`. Вложенный `basePath` размещается аналогично. Не удаляйте префикс из HTML и не переписывайте пути `_next/` вручную.

Перед reload выполните `nginx -t`. В Nginx `add_header` может перестать наследоваться в `location`, если там объявлены другие `add_header`: включите этот snippet также в такие location либо явно настройте корректное наследование своей версии Nginx. `always` сохраняет заголовки на ошибках. HSTS включайте отдельно только после проверки собственного HTTPS-домена и политики поддоменов.

## GitHub Pages

GitHub Pages **не применяет** `_headers`, Nginx snippets или `next.config.headers()` к статическому экспорту. На текущем GitHub Pages эти файлы являются артефактами готовой конфигурации, а не действующими HTTP-заголовками. Не утверждайте, что CSP уже защищает live Pages, только потому что файл присутствует в репозитории.

Для реального применения нужны поддерживающий headers хостинг либо настроенный reverse proxy/Worker перед Pages. CSP `<meta>` не является равноценной заменой: `frame-ancestors` и другие HTTP-only механизмы так не включаются. Окончательная проверка — фактические HTTP responses и браузер на целевом домене; реальная оплата всех операторов этой документацией не сертифицирована.
