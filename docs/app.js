"use strict";

const ENDPOINT = "https://script.google.com/macros/s/AKfycbwCFY8RA9Nf6GseGw_v1Vuhw1GWPcjEt4X3L-tMS_UtBGJKp5NKUUvefslzolEM0qY/exec";
const form = document.getElementById("registration-form");
const button = document.getElementById("submit-button");
const label = button.querySelector(".button-label");
const icon = button.querySelector(".button-arrow");
const statusLine = document.getElementById("form-status");
const fields = [...form.querySelectorAll(".field-block input")];

function display(state, message = "") {
  const sending = state === "sending";
  const success = state === "success";
  form.dataset.state = state;
  fields.forEach(input => { input.readOnly = sending; });
  button.disabled = sending || success;
  button.setAttribute("aria-busy", String(sending));
  button.classList.toggle("is-loading", sending);
  button.classList.toggle("is-success", success);
  label.textContent = sending ? "ENVIANT…" : success ? "JA ESTEU INSCRITS" : "APUNTAR LA PARELLA";
  icon.textContent = sending ? "" : "✓";
  statusLine.classList.toggle("is-error", state === "error");
  statusLine.classList.toggle("is-pending", sending);
  statusLine.textContent = message;
  if (message) statusLine.scrollIntoView({block:"nearest"});
}

function validName(value) {
  return /[\p{L}\p{N}]/u.test(value) &&
    !/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff@<>]|https?:|www\./i.test(value);
}

async function submitPair(payload) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      body: new URLSearchParams(payload),
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: controller.signal
    });
    if (!response.ok) throw new Error("service");
    const result = await response.json();
    if (result?.error === "invalid" || result?.error === "busy") return result;
    if (result?.ok !== true || !/^F27-[A-F0-9]{8}$/.test(result.ref)) throw new Error("receipt");
    return result;
  } finally {
    clearTimeout(timeout);
  }
}

form.addEventListener("input", () => {
  if (form.dataset.state !== "sending") display("idle");
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (["sending","success"].includes(form.dataset.state) || !form.reportValidity()) return;
  const [team, a, b] = fields.map(input => input.value.trim().replace(/\s+/g," "));
  const invalid = fields.find(input => !validName(input.value));
  if (invalid) {
    display("error", "Revisa els noms. Escriu-los sense enllaços ni adreces electròniques.");
    invalid.focus();
    return;
  }
  if (form.elements._honey.value) {
    display("error", "Revisa els camps que ha omplit automàticament el navegador.");
    form.elements._honey.value = "";
    return;
  }
  if (navigator.onLine === false) {
    display("error", "No tens connexió. Quan tornes a tindre internet, prem el botó de nou.");
    return;
  }
  const payload = {event:"futboli-2027", team, a, b};
  display("sending");
  const notice = setTimeout(() => display("sending","Estem comprovant la inscripció…"), 4500);
  let result;
  try {
    result = await submitPair(payload);
  } catch {
    // The first request may have been stored. The server reuses the same receipt.
    if (navigator.onLine !== false) {
      display("sending","Estem comprovant la inscripció…");
      try { result = await submitPair(payload); } catch { /* Keep the form intact. */ }
    }
  } finally {
    clearTimeout(notice);
  }

  if (result?.ok === true && !result.error) {
    form.reset();
    display("success", "Inscripció confirmada. Guarda la referència " + result.ref + ".");
  } else if (result?.error === "busy") {
    display("error", "El servei està ocupat. Torna-ho a provar d’ací a un minut amb les mateixes dades.");
  } else if (result?.error === "invalid") {
    display("error", "Revisa el nom de la parella i els noms dels dos jugadors.");
  } else {
    display("error", "No hem pogut confirmar la inscripció. Comprova la connexió i torna-ho a provar amb les mateixes dades. La parella no es duplicarà.");
  }
});

display("idle");
