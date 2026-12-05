const EMAIL = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;

export type CommissionRequest = {
  name: string;
  email: string;
  description: string;
  size: string;
  budget: string;
  deadline: string;
  reference: string;
};

export function parseCommissionRequest(
  formData: FormData,
): { ok: true; request: CommissionRequest } | { ok: false; error: string } {
  const name = line(String(formData.get("name") ?? ""), 80);
  if (!name.value) return { ok: false, error: "Enter your name." };
  if (name.tooLong) return { ok: false, error: "Shorten your name." };

  const email = String(formData.get("email") ?? "").trim();
  if (!email || !isEmail(email)) return { ok: false, error: "Enter your email." };

  const description = paragraph(String(formData.get("description") ?? ""), 4000);
  if (!description.value) return { ok: false, error: "Enter a project description." };
  if (description.tooLong) return { ok: false, error: "Shorten the project description." };

  const size = line(String(formData.get("size") ?? ""), 120);
  const budget = line(String(formData.get("budget") ?? ""), 120);
  const deadline = line(String(formData.get("deadline") ?? ""), 120);
  if (size.tooLong) return { ok: false, error: "Shorten the size." };
  if (budget.tooLong) return { ok: false, error: "Shorten the budget." };
  if (deadline.tooLong) return { ok: false, error: "Shorten the deadline." };

  const reference = referenceLink(String(formData.get("reference") ?? ""));
  if (!reference.ok) return reference;

  return {
    ok: true,
    request: {
      name: name.value,
      email,
      description: description.value,
      size: size.value,
      budget: budget.value,
      deadline: deadline.value,
      reference: reference.value,
    },
  };
}

export function isEmail(value: string) {
  return value.length <= 254 && EMAIL.test(value);
}

export function commissionMessage(request: CommissionRequest, preview: boolean) {
  const lines = [
    ...(preview ? ["Preview test."] : []),
    `Name\n${request.name}`,
    `Email\n${request.email}`,
    `Project description\n${request.description}`,
    ...(request.size ? [`Size\n${request.size}`] : []),
    ...(request.budget ? [`Budget\n${request.budget}`] : []),
    ...(request.deadline ? [`Deadline\n${request.deadline}`] : []),
    ...(request.reference ? [`Reference link\n${request.reference}`] : []),
  ];
  const text = lines.join("\n\n");
  const subjectName = request.name.slice(0, 80);
  const subject = `${preview ? "[Preview] " : ""}Commission request from ${subjectName}`;

  return {
    subject,
    text,
    html: lines
      .map((section) => `<p>${escapeHtml(section).replaceAll("\n", "<br>")}</p>`)
      .join(""),
  };
}

function line(value: string, max: number) {
  const cleaned = value
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { value: cleaned, tooLong: cleaned.length > max };
}

function paragraph(value: string, max: number) {
  const cleaned = value
    .replace(/\r\n/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
  return { value: cleaned, tooLong: cleaned.length > max };
}

function referenceLink(value: string): { ok: true; value: string } | { ok: false; error: string } {
  const cleaned = value.trim();
  if (!cleaned) return { ok: true, value: "" };
  if (cleaned.length > 500) return { ok: false, error: "Shorten the reference link." };

  try {
    const url = new URL(cleaned);
    if (url.protocol !== "https:") {
      return { ok: false, error: "Enter a reference link that starts with https://." };
    }
    return { ok: true, value: url.toString() };
  } catch {
    return { ok: false, error: "Enter a reference link that starts with https://." };
  }
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
