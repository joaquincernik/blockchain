<template>
  <div class="min-h-screen bg-[radial-gradient(circle_at_top,_#dbeafe,_#f8fafc_45%,_#e2e8f0_100%)] py-10 text-slate-900">
    <div class="mx-auto max-w-5xl px-4">
      <div class="overflow-hidden rounded-[2rem] border border-slate-200 bg-white/95 shadow-[0_24px_80px_rgba(15,23,42,0.14)] backdrop-blur">
        <header class="bg-[linear-gradient(135deg,#0f172a_0%,#0f766e_55%,#14b8a6_100%)] px-8 py-10 text-white">
          <p class="text-sm font-semibold uppercase tracking-[0.35em] text-teal-100">TP 4</p>
          <h1 class="mt-3 text-4xl font-black tracking-tight sm:text-5xl">Stamper Web</h1>
          <p class="mt-4 max-w-3xl text-sm leading-6 text-teal-50 sm:text-base">
            Aplicacion web en Vue.js para calcular el hash SHA-256 de un archivo y consultar la API REST.
          </p>
        </header>

        <main class="grid gap-8 px-6 py-8 lg:grid-cols-[1.15fr_0.85fr] lg:px-8">
          <section class="space-y-6">
            <div class="rounded-[1.75rem] border border-slate-200 bg-slate-50 p-6">
              <div class="flex items-center justify-between gap-4">
                <div>
                  <h2 class="text-xl font-bold text-slate-900">Archivo</h2>
                  <p class="mt-1 text-sm text-slate-600">
                    El archivo se procesa en el navegador y solo se envia el hash a la API.
                  </p>
                </div>
                <span class="rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-500 shadow-sm">
                  {{ fileName ? "Archivo cargado" : "Esperando archivo" }}
                </span>
              </div>

              <label
                class="mt-6 flex cursor-pointer flex-col items-center justify-center rounded-[1.5rem] border-2 border-dashed border-teal-300 bg-white px-6 py-10 text-center transition hover:border-teal-500 hover:bg-teal-50"
              >
                <input
                  ref="fileInput"
                  type="file"
                  class="hidden"
                  @change="handleFileUpload"
                />
                <span class="text-lg font-semibold text-slate-800">Seleccionar archivo</span>
                <span class="mt-2 max-w-md text-sm text-slate-500">
                  Puede ser cualquier tipo de archivo.
                </span>
              </label>

              <div class="mt-6 grid gap-4 md:grid-cols-2">
                <article class="rounded-[1.5rem] bg-white p-5 shadow-sm ring-1 ring-slate-200">
                  <p class="text-xs font-semibold uppercase tracking-[0.25em] text-slate-400">Nombre</p>
                  <p class="mt-3 break-words text-sm font-semibold text-slate-900">
                    {{ fileName || "Ningun archivo seleccionado" }}
                  </p>
                </article>

                <article class="rounded-[1.5rem] bg-white p-5 shadow-sm ring-1 ring-slate-200">
                  <p class="text-xs font-semibold uppercase tracking-[0.25em] text-slate-400">Hash SHA-256</p>
                  <p class="mt-3 break-all font-mono text-xs text-slate-700 sm:text-sm">
                    {{ fileHash || "Todavia no se calculo el hash." }}
                  </p>
                </article>
              </div>
            </div>

            <div class="grid gap-3 sm:grid-cols-3">
              <button
                class="rounded-[1.25rem] bg-emerald-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
                :disabled="!fileHash || processing"
                @click="checkHash"
              >
                Verificar registro
              </button>

              <button
                class="rounded-[1.25rem] bg-sky-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-sky-600/25 transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
                :disabled="!fileHash || processing"
                @click="stampHash"
              >
                Registrar hash
              </button>

              <button
                class="rounded-[1.25rem] border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                :disabled="processing"
                @click="clearForm"
              >
                Limpiar
              </button>
            </div>
          </section>

          <aside class="space-y-6">
            <div class="rounded-[1.75rem] border border-slate-200 bg-slate-950 p-6 text-slate-100 shadow-[0_18px_60px_rgba(15,23,42,0.26)]">
              <div class="flex items-start justify-between gap-4">
                <div>
                  <p class="text-xs font-semibold uppercase tracking-[0.3em] text-teal-300">API REST</p>
                  <h2 class="mt-2 text-2xl font-bold">Resultado</h2>
                </div>
                <span class="rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide" :class="badgeClass">
                  {{ processing ? "Procesando" : "Listo" }}
                </span>
              </div>

              <p class="mt-4 text-sm leading-6 text-slate-300">
                Endpoint base:
                <span class="font-mono text-xs text-white sm:text-sm">{{ apiBaseUrl }}</span>
              </p>

              <div class="mt-4 rounded-[1.25rem] px-4 py-3 text-sm" :class="statusClass">
                <p class="font-semibold">{{ statusTitle }}</p>
                <p v-if="responseStatus !== null" class="mt-2">
                  Codigo HTTP: <span class="font-mono">{{ responseStatus }}</span>
                </p>
                <p v-if="responseMessage" class="mt-1 break-words">
                  Mensaje: {{ responseMessage }}
                </p>
              </div>

              <div class="mt-5 rounded-[1.5rem] bg-slate-900 p-4">
                <p class="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">Respuesta JSON</p>
                <pre
                  v-if="formattedResult"
                  class="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words text-sm text-emerald-200"
                >{{ formattedResult }}</pre>
                <p v-else class="mt-3 text-sm text-slate-500">
                  Todavia no hay respuesta para mostrar.
                </p>
              </div>
            </div>

            <div class="rounded-[1.75rem] border border-slate-200 bg-white p-6">
              <h2 class="text-lg font-bold text-slate-900">Acciones</h2>
              <ul class="mt-4 space-y-3 text-sm text-slate-600">
                <li class="rounded-2xl bg-slate-50 px-4 py-3">
                  <span class="font-semibold text-slate-900">Verificar registro:</span>
                  usa `GET /stamped/:hash`.
                </li>
                <li class="rounded-2xl bg-slate-50 px-4 py-3">
                  <span class="font-semibold text-slate-900">Registrar hash:</span>
                  usa `POST /stamp`.
                </li>
                <li class="rounded-2xl bg-slate-50 px-4 py-3">
                  <span class="font-semibold text-slate-900">Codigo y mensaje:</span>
                  siempre se muestran el estado HTTP y el mensaje devuelto por la API.
                </li>
              </ul>
            </div>
          </aside>
        </main>
      </div>
    </div>
  </div>
</template>

<script>
import CryptoJS from "crypto-js";

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

export default {
  data() {
    return {
      apiBaseUrl,
      fileHash: "",
      fileName: "",
      processing: false,
      responseStatus: null,
      responseMessage: "",
      result: null,
    };
  },
  computed: {
    badgeClass() {
      return this.processing
        ? "bg-amber-400/20 text-amber-200"
        : "bg-emerald-400/20 text-emerald-200";
    },
    formattedResult() {
      return this.result ? JSON.stringify(this.result, null, 2) : "";
    },
    statusTitle() {
      if (this.processing) return "Procesando solicitud...";
      if (this.responseStatus === null) return "Seleccione un archivo y ejecute una accion.";
      return this.responseStatus >= 200 && this.responseStatus < 300
        ? "Operacion completada."
        : "La API devolvio un error.";
    },
    statusClass() {
      if (this.processing || this.responseStatus === null) {
        return "bg-slate-900 text-slate-200";
      }

      return this.responseStatus >= 200 && this.responseStatus < 300
        ? "bg-emerald-500/15 text-emerald-200"
        : "bg-rose-500/15 text-rose-200";
    },
  },
  methods: {
    async handleFileUpload(event) {
      const file = event.target.files[0];
      console.log(file);
      
      if (!file) {
        this.clearForm();
        return;
      }

      const arrayBuffer = await file.arrayBuffer(); //trae los bytes del archivo
      console.log("Binario del archivo " + arrayBuffer);
      
      const numerosEnBytes = new Uint8Array(arrayBuffer) //agrupa el buffer en bytes
      console.log("Numeros en bytes " + numerosEnBytes);

      const wordArray = CryptoJS.lib.WordArray.create(numerosEnBytes);
      console.log("Word array" + wordArray);
      
      const h = CryptoJS.SHA256(wordArray).toString()
      
      this.fileName = file.name;
      this.fileHash = `0x${h}`;
      this.responseStatus = null;
      this.responseMessage = `Hash calculado para ${file.name}.`;
      this.result = null;
    },

    async parseResponse(response) {
      const contentType = response.headers.get("content-type") || "";

      if (contentType.includes("application/json")) {
        return response.json();
      }

      const text = await response.text();
      return text ? { message: text } : {};
    },

    getResponseMessage(payload, fallbackMessage) {
      if (payload && typeof payload.message === "string" && payload.message.trim()) {
        return payload.message;
      }

      return fallbackMessage;
    },

    updateResponse(response, payload, fallbackMessage) {
      this.responseStatus = response.status;
      this.responseMessage = this.getResponseMessage(payload, fallbackMessage);
      this.result = payload;
    },

    async runRequest(url, options, fallbackMessage) {
      this.processing = true;
      this.responseStatus = null;
      this.responseMessage = "";
      this.result = null;

      try {
        const response = await fetch(url, options);
        const payload = await this.parseResponse(response);
        this.updateResponse(response, payload, fallbackMessage);
      } catch (error) {
        this.responseStatus = 0;
        this.responseMessage = error.message || "No fue posible conectar con la API REST.";
        this.result = { message: this.responseMessage };
      } finally {
        this.processing = false;
      }
    },

    async checkHash() {
      if (!this.fileHash) return;

      await this.runRequest(
        `${this.apiBaseUrl}/stamped/${encodeURIComponent(this.fileHash)}`,
        undefined,
        "Respuesta sin mensaje.",
      ); 
    },

    async stampHash() {
      if (!this.fileHash) return;

      await this.runRequest(
        `${this.apiBaseUrl}/stamp`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ hash: this.fileHash }),
        },
        "Respuesta sin mensaje.",
      );
    },

    clearForm() {
      this.fileName = "";
      this.fileHash = "";
      this.processing = false;
      this.responseStatus = null;
      this.responseMessage = "";
      this.result = null;

      if (this.$refs.fileInput) {
        this.$refs.fileInput.value = "";
      }
    },
  },
};
</script>
