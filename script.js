// Configure these values with the campaign organizer's real information.
const campaignConfig = {
  goal: 6500,
  // Set this to the confirmed amount; contributions registered in this browser are added separately.
  raised: 0,
  supporters: 0,
  pixCode: "00020126580014BR.GOV.BCB.PIX0136ef303c07-7e05-4d5b-8a9c-aba04ac818cd5204000053039865802BR5925Samuel Ferreira de Macedo6009SAO PAULO621405100juGb2LI6K6304E714",
};

const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 2,
});

const MAX_PIX_AMOUNT = 9999999999.99;
const donateButton = document.querySelector("#donate-button");
const amountInput = document.querySelector("#custom-amount");
const paymentHint = document.querySelector("#payment-hint");
const toast = document.querySelector("#toast");
const pixDialog = document.querySelector("#pix-dialog");
const pixQrCode = document.querySelector("#pix-qr-code");
const pixCopyCode = document.querySelector("#pix-copy-code");
const pixRegisterButton = document.querySelector("#pix-register-button");
const donationConfirmation = document.querySelector("#donation-confirmation");
let selectedAmount = 50;
let currentPixPayload = "";
let currentPixAmount = 0;
let toastTimeout;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => {
    toast.classList.remove("visible");
  }, 3200);
}

function selectAmount(amount) {
  selectedAmount = amount;
  donateButton.innerHTML = `Doar ${currency.format(amount)} <span aria-hidden="true">→</span>`;
  document.querySelectorAll(".amount-option").forEach((button) => {
    const isSelected = Number(button.dataset.amount) === amount;
    button.classList.toggle("selected", isSelected);
    button.setAttribute("aria-pressed", String(isSelected));
  });
  amountInput.value = "";
}

function parseTlv(payload) {
  const fields = [];
  let offset = 0;

  while (offset < payload.length) {
    const id = payload.slice(offset, offset + 2);
    const lengthText = payload.slice(offset + 2, offset + 4);
    const length = Number(lengthText);

    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(lengthText) || offset + 4 + length > payload.length) {
      throw new Error("O código Pix configurado tem um formato inválido.");
    }

    fields.push({ id, value: payload.slice(offset + 4, offset + 4 + length) });
    offset += 4 + length;
  }

  return fields;
}

function calculatePixCrc(payload) {
  let crc = 0xffff;

  for (let index = 0; index < payload.length; index += 1) {
    const character = payload.charCodeAt(index);
    if (character > 0x7f) {
      throw new Error("O código Pix contém caracteres não suportados.");
    }

    crc ^= character << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }

  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function createPixPayload(amount) {
  const baseCode = campaignConfig.pixCode.trim();
  if (!baseCode) {
    throw new Error("Esta vaquinha ainda não tem um código Pix configurado.");
  }

  const fields = parseTlv(baseCode);
  const checksum = fields.pop();

  if (!checksum || checksum.id !== "63" || !/^[0-9A-Fa-f]{4}$/.test(checksum.value)) {
    throw new Error("O código Pix configurado não possui um checksum válido.");
  }

  const withoutChecksum = baseCode.slice(0, -4);
  if (calculatePixCrc(withoutChecksum) !== checksum.value.toUpperCase()) {
    throw new Error("O checksum do código Pix configurado não confere.");
  }

  const amountField = { id: "54", value: amount.toFixed(2) };
  const existingAmountIndex = fields.findIndex((field) => field.id === "54");
  if (existingAmountIndex >= 0) {
    fields[existingAmountIndex] = amountField;
  } else {
    const countryIndex = fields.findIndex((field) => field.id === "58");
    if (countryIndex < 0) {
      throw new Error("Não foi possível localizar o campo do país no código Pix.");
    }
    fields.splice(countryIndex, 0, amountField);
  }

  const content = fields.map(({ id, value }) => {
    if (value.length > 99) {
      throw new Error("Um campo do código Pix ultrapassou o tamanho permitido.");
    }
    return `${id}${String(value.length).padStart(2, "0")}${value}`;
  }).join("") + "6304";

  return `${content}${calculatePixCrc(content)}`;
}

function openPixDialog(amount) {
  try {
    currentPixPayload = createPixPayload(amount);
  } catch (error) {
    paymentHint.textContent = error.message;
    showToast("Não foi possível preparar o pagamento Pix. Confira o código configurado.");
    return;
  }

  currentPixAmount = amount;
  pixCopyCode.value = currentPixPayload;
  document.querySelector("#pix-dialog-amount").textContent = currency.format(amount);
  pixRegisterButton.disabled = false;
  pixRegisterButton.textContent = "Já fiz o Pix — registrar neste navegador";
  pixQrCode.replaceChildren();

  if (typeof QRCode === "undefined") {
    pixQrCode.textContent = "Não foi possível carregar o gerador de QR Code. Use o código Pix copia e cola abaixo.";
  } else {
    try {
      new QRCode(pixQrCode, {
        text: currentPixPayload,
        width: 220,
        height: 220,
        colorDark: "#26332e",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.M,
      });
    } catch (error) {
      pixQrCode.textContent = "Não foi possível gerar o QR Code. Use o código Pix copia e cola abaixo.";
      showToast("Não foi possível gerar o QR Code. O código Pix continua disponível para copiar.");
    }
  }

  paymentHint.textContent = `QR Code Pix pronto para ${currency.format(amount)}.`;
  pixDialog.showModal();
}

function updateCampaignProgress() {
  const percent = campaignConfig.goal > 0
    ? Math.min(100, Math.round((campaignConfig.raised / campaignConfig.goal) * 100))
    : 0;

  document.querySelector("#raised-amount").textContent = currency.format(campaignConfig.raised);
  document.querySelector("#goal-amount").textContent = currency.format(campaignConfig.goal);
  document.querySelector("#supporter-count").textContent = campaignConfig.supporters;
  document.querySelector("#progress-percent").textContent = `${percent}%`;
  document.querySelector("#progress-track").setAttribute("aria-valuenow", String(percent));
  document.querySelector("#progress-fill").style.width = `${percent}%`;
}

document.querySelectorAll(".amount-option").forEach((button) => {
  button.addEventListener("click", () => selectAmount(Number(button.dataset.amount)));
});

amountInput.addEventListener("input", () => {
  const amount = Number(amountInput.value);
  document.querySelectorAll(".amount-option").forEach((button) => {
    button.classList.remove("selected");
    button.setAttribute("aria-pressed", "false");
  });

  if (Number.isFinite(amount) && amount > 0) {
    selectedAmount = amount;
    donateButton.innerHTML = `Doar ${currency.format(amount)} <span aria-hidden="true">→</span>`;
  } else {
    donateButton.textContent = "Digite um valor válido para doar";
  }
});

donateButton.addEventListener("click", () => {
  const customAmount = amountInput.value.trim();
  const amount = customAmount ? Number(customAmount) : selectedAmount;

  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_PIX_AMOUNT) {
    paymentHint.textContent = `Escolha um valor entre R$ 1,00 e ${currency.format(MAX_PIX_AMOUNT)}.`;
    amountInput.focus();
    return;
  }

  openPixDialog(amount);
});

document.querySelector("#pix-close-button").addEventListener("click", () => pixDialog.close());

pixDialog.addEventListener("click", (event) => {
  if (event.target === pixDialog) {
    pixDialog.close();
  }
});

document.querySelector("#pix-copy-button").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(currentPixPayload);
    showToast("Código Pix com o valor escolhido copiado.");
  } catch (error) {
    showToast("Não foi possível copiar o código. Selecione e copie o texto acima.");
    pixCopyCode.focus();
    pixCopyCode.select();
  }
});

pixRegisterButton.addEventListener("click", () => {
  if (!currentPixPayload || !Number.isFinite(currentPixAmount) || currentPixAmount <= 0) {
    showToast("Gere um código Pix antes de registrar uma contribuição.");
    return;
  }

  donationConfirmation.textContent =
    `Obrigado! Você informou que fez um Pix de ${currency.format(currentPixAmount)}. Aguarde até o organizador confirmar o recebimento e atualizar o total no site. O valor só aparecerá na arrecadação depois dessa atualização.`;
  donationConfirmation.hidden = false;
  pixDialog.close();
  donationConfirmation.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

document.querySelectorAll(".share-button").forEach((button) => {
  button.addEventListener("click", async () => {
    const shareUrl = new URL(window.location.href);
    shareUrl.hash = "";

    if (shareUrl.protocol === "file:") {
      showToast("Publique o site na internet primeiro. Este endereço local só funciona no seu computador.");
      return;
    }

    const shareData = {
      title: document.title,
      text: "Ajude um adolescente de 16 anos a arrecadar R$ 6.500,00 para montar o primeiro PC.",
      url: shareUrl.toString(),
    };

    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(shareData.url);
        copied = true;
      } else {
        const temporaryInput = document.createElement("textarea");
        temporaryInput.value = shareData.url;
        temporaryInput.setAttribute("readonly", "");
        temporaryInput.style.position = "fixed";
        temporaryInput.style.opacity = "0";
        document.body.appendChild(temporaryInput);
        temporaryInput.select();
        copied = document.execCommand("copy");
        temporaryInput.remove();

        if (!copied) {
          throw new Error("O navegador não conseguiu copiar o link.");
        }
      }
    } catch (error) {
      console.error("Não foi possível copiar o link da campanha.", error);
    }

    if (navigator.share) {
      try {
        await navigator.share(shareData);
        showToast(copied
          ? "Link copiado. Escolha um aplicativo para compartilhar a campanha."
          : "Escolha um aplicativo para compartilhar a campanha.");
      } catch (error) {
        if (error.name === "AbortError") {
          showToast(copied
            ? "Link copiado. O compartilhamento foi cancelado."
            : "O compartilhamento foi cancelado.");
        } else {
          console.error("Não foi possível abrir o compartilhamento do dispositivo.", error);
          showToast(copied
            ? "Link copiado. Cole-o no WhatsApp, Telegram ou outro aplicativo."
            : "Não foi possível compartilhar nem copiar o link.");
        }
      }
      return;
    }

    showToast(copied
      ? "Link copiado. Cole-o no WhatsApp, Instagram, Telegram ou outro aplicativo."
      : "Não foi possível copiar o link neste navegador.");
  });
});

updateCampaignProgress();
