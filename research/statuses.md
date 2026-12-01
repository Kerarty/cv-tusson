# Коды ответов, проверенные 01.12.2026

Проверялось curl с паузой, без обхода защиты.

## Основной домен

| URL | Код |
|---|---|
| https://tusson.by/ | 200 |
| https://tusson.by/about/ | 200 |
| https://tusson.by/contacts/ | 200 |
| https://tusson.by/news/ | 200 |
| https://tusson.by/about/vopros-otvet/ | 200 |
| https://tusson.by/about/clients/ | 200 |
| https://tusson.by/projects/retail/3298/ | 200 |
| https://tusson.by/sitemap.xml | 200 |
| https://tusson.by/robots.txt | 200 |
| https://tusson.by/catalog/ | 404 |
| https://tusson.by/catalog/bankomaty/ | 404 |
| https://tusson.by/service/ | 404 |

## Поддомены

| URL | Код |
|---|---|
| https://bank.tusson.by/catalog/bankomaty/ | 200 |
| https://pos.tusson.by | 200 (медленный первый ответ, до 40 с) |

DNS: bank / pos / retail / www / apex — все на 134.17.15.89.

Замечание для протокола: серия запросов подряд давала 000 (таймаут),
при одиночных запросах с паузой — стабильные 200/404. Это ограничение
моего способа съёма, а не свойство сайта. В резюме такие «находки»
не пойдут — иначе получится ложный баг.
