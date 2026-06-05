const form = document.getElementById("summaryForm");
const pdfUrlInput = document.getElementById("pdfUrl");
const pdfFileInput = document.getElementById("pdfFile");
const summarizeButton = document.getElementById("summarizeButton");
const statusMessage = document.getElementById("status");
const errorMessage = document.getElementById("error");
const resultArea = document.getElementById("result");
const copyButton = document.getElementById("copyButton");
const downloadButton = document.getElementById("downloadButton");

function showStatus(message) {
  statusMessage.textContent = message;
  statusMessage.hidden = !message;
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = !message;
}

function setLoading(isLoading) {
  summarizeButton.disabled = isLoading;
  pdfUrlInput.disabled = isLoading;
  pdfFileInput.disabled = isLoading;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const pdfUrl = pdfUrlInput.value.trim();
  const pdfFile = pdfFileInput.files[0];

  showError("");
  resultArea.value = "";

  if (!pdfUrl && !pdfFile) {
    showError("Anna PDF-linkki tai lataa PDF-tiedosto.");
    return;
  }

  const formData = new FormData();
  if (pdfFile) {
    formData.append("pdfFile", pdfFile);
  } else {
    formData.append("pdfUrl", pdfUrl);
  }

  try {
    setLoading(true);
    showStatus("Tiivistelmää tehdään...");

    const response = await fetch("/api/summarize", {
      method: "POST",
      body: formData,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || "Tiivistelmää ei voitu tehdä. Yritä uudelleen.");
    }

    resultArea.value = data.html || "";
    showStatus("Tiivistelmä valmis.");
  } catch (error) {
    showStatus("");
    showError(error.message || "Tapahtui odottamaton virhe.");
  } finally {
    setLoading(false);
  }
});

copyButton.addEventListener("click", async () => {
  showError("");

  if (!resultArea.value.trim()) {
    showError("Ei kopioitavaa HTML-sisältöä.");
    return;
  }

  try {
    await navigator.clipboard.writeText(resultArea.value);
    showStatus("HTML kopioitu leikepöydälle.");
  } catch {
    showError("Kopiointi ei onnistunut. Valitse teksti ja kopioi se käsin.");
  }
});

downloadButton.addEventListener("click", () => {
  showError("");

  if (!resultArea.value.trim()) {
    showError("Ei ladattavaa HTML-sisältöä.");
    return;
  }

  const blob = new Blob([resultArea.value], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "poytakirjatiivistelma.html";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});
