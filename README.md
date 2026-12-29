# Inscripcions · Torneig de Futbolí 2027

[Obrir el formulari públic](https://adrianstoot.github.io/inscripcions-futboli-2027/)

GitHub Pages publica `docs/` des de `main`. El servei d’inscripcions funciona en un projecte independent de Google Apps Script. El fitxer `backend/Code.gs` conserva la versió del codi del servei. Actualitzar este repositori no desplega automàticament canvis a Google.

## Funcionament

- La parella rep una referència una vegada guardada la inscripció. Cal conservar-la.
- Si no arriba la resposta, es pot repetir l’enviament amb les mateixes dades. Els espais addicionals, les majúscules i l’ordre dels jugadors no canvien la referència.
- Les inscripcions i les adreces dels organitzadors queden en les propietats privades del projecte d’Apps Script. No les puges a GitHub.
- Si l’enviament de correu falla, la inscripció queda guardada. L’activador de temps executa `reintentarPendientes` cada 15 minuts i revisa fins a cinc avisos pendents per execució. El camp `sent` indica que el servei de correu ha acceptat el missatge. La recepció final es comprova en la bústia.
- Si el servei està ocupat, torna-ho a provar al cap d’un minut. Es limiten les altes noves a 15 per minut.

## Manteniment

En Apps Script, obri «Inscripcions Futbolí 2027» amb el compte organitzador. En la configuració del projecte, `PRIMARY` és el destinatari principal i `COPY` és el segon destinatari directe (enviat juntament en el camp `To`). Les entrades que comencen per `F27_` contenen les inscripcions. Les marques `test: true` identifiquen proves, que no s’han de comptar com a parelles. No canvies ni esborres entrades en editar la configuració.

Per a canviar el codi del servei, actualitza el projecte, crea una versió i edita la implementació web existent per a conservar la URL. Comprova l’activador en la pestanya «Activadores». Per a provar canvis sense enviar correus ni escriure en producció, executa des de l’arrel del repositori amb Node.js 22 o superior.

```sh
node --test tests/*.test.mjs
```
