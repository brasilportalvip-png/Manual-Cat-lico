import React, { useState } from "react";


import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";


import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { auth } from "../firebase";

interface AuthModalProps {
  onClose?: () => void;
}





function getOrCreateDeviceId(): string {
  const storageKey = "manual_catolico_device_id";

  const existingDeviceId = localStorage.getItem(storageKey);

  if (existingDeviceId) {
    return existingDeviceId;
  }

  const newDeviceId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random()
          .toString(36)
          .slice(2)}`;

  localStorage.setItem(storageKey, newDeviceId);

  return newDeviceId;
}





export default function AuthModal({ onClose }: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
const [error, setError] = useState("");
const [success, setSuccess] = useState("");

// Controla a exibição do botão de reenviar confirmação
const [showResendVerification, setShowResendVerification] =
  useState(false);

// Controla o carregamento enquanto o e-mail é reenviado
const [resendingVerification, setResendingVerification] =
  useState(false);









const handleResendVerification = async () => {
  setError("");
  setSuccess("");

  if (!email.trim()) {
    setError("Digite seu e-mail para reenviar a confirmação.");
    return;
  }

  if (!password) {
    setError("Digite sua senha para reenviar a confirmação.");
    return;
  }

  setResendingVerification(true);

  try {
    // Entra temporariamente na conta
    const result = await signInWithEmailAndPassword(
      auth,
      email.trim(),
      password
    );

    // Atualiza as informações do usuário
    await result.user.reload();

    // Caso o e-mail já tenha sido confirmado
    if (result.user.emailVerified) {
      setShowResendVerification(false);

      setSuccess(
        "Seu e-mail já está confirmado. Clique em Entrar novamente."
      );

      await signOut(auth);
      return;
    }

    // Define o idioma do e-mail enviado pelo Firebase
    auth.languageCode = "pt-BR";

    // Envia um novo link de confirmação
    await sendEmailVerification(result.user);

    // Encerra a sessão temporária
    await signOut(auth);

    setSuccess(
      "Um novo link de confirmação foi enviado. Verifique sua caixa de entrada, Spam, Lixo eletrônico e Promoções."
    );

    setShowResendVerification(false);
  } catch (err: any) {
    console.error("Erro ao reenviar confirmação:", err);

    switch (err?.code) {
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        setError(
          "E-mail ou senha incorretos. Confira os dados e tente novamente."
        );
        break;

      case "auth/too-many-requests":
        setError(
          "Foram realizadas muitas tentativas. Aguarde alguns minutos antes de tentar novamente."
        );
        break;

      case "auth/network-request-failed":
        setError(
          "Não foi possível conectar. Verifique sua internet e tente novamente."
        );
        break;

      default:
        setError(
          "Não foi possível reenviar o e-mail de confirmação. Tente novamente."
        );
    }
  } finally {
  if (auth.currentUser) {
    await signOut(auth);
  }

  setResendingVerification(false);
}
};













  const handleSubmit = async (e: React.FormEvent) => {
  e.preventDefault();

  setError("");
  setSuccess("");
  setShowResendVerification(false);
  setLoading(true);

    try {
      if (mode === "register") {
        if (!name.trim()) {
          setError("Digite seu nome.");
          setLoading(false);
          return;
        }

        const result = await createUserWithEmailAndPassword(
          auth,
          email,
          password
        );

        await updateProfile(result.user, {
          displayName: name.trim(),
        });

        

await sendEmailVerification(result.user);

await signOut(auth);

setSuccess(
  "Conta criada. Enviamos um link de confirmação para seu e-mail. Confirme o endereço antes de entrar."
);

setMode("login");
setPassword("");
setLoading(false);
return;




} else {
  const result = await signInWithEmailAndPassword(
    auth,
    email,
    password
  );

  



await result.user.reload();

if (!result.user.emailVerified) {
  setError(
    "Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada, Spam, Lixo eletrônico ou Promoções."
  );

  // Mostra o botão de reenviar confirmação
  setShowResendVerification(true);

  // Encerra a sessão porque o e-mail ainda não foi confirmado
  await signOut(auth);

  setLoading(false);
  return;
}

// Caso esteja confirmado, esconde o botão
setShowResendVerification(false);






  const idToken = await result.user.getIdToken(true);

  const createUserResponse = await fetch("/api/users/create", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    



body: JSON.stringify({
  displayName: result.user.displayName || "",
  deviceId: getOrCreateDeviceId(),
  browser: navigator.userAgent,
}),





  });

  if (!createUserResponse.ok) {
    throw new Error("Erro ao sincronizar o perfil.");
  }
}

if (onClose) {
  onClose();
}




    } catch (err: any) {
      setError(
        "Não foi possível continuar. Verifique os dados e tente novamente."
      );

      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const changeMode = () => {
  setMode((currentMode) =>
    currentMode === "register" ? "login" : "register"
  );

  setError("");
  setSuccess("");
  setPassword("");
  setShowPassword(false);
  setShowResendVerification(false);
};

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center overflow-y-auto bg-black/85 px-3 py-4 backdrop-blur-sm sm:px-5 sm:py-6">
      <div className="relative my-auto w-full max-w-md overflow-hidden rounded-3xl border border-amber-500/60 bg-[#FFFDF7] shadow-[0_0_50px_rgba(245,158,11,0.35)] sm:max-w-lg lg:max-w-xl">
        {/* Fundo decorativo */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -left-20 -top-20 h-52 w-52 rounded-full bg-amber-300/20 blur-3xl" />
          <div className="absolute -bottom-20 -right-20 h-52 w-52 rounded-full bg-stone-700/10 blur-3xl" />
        </div>

        <div className="relative px-4 pb-6 pt-5 sm:px-8 sm:pb-8 sm:pt-7">
          {/* Imagem do Irmão Teófilo */}
          <div className="flex flex-col items-center text-center">
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-amber-400/30 blur-xl" />

              <img
                src="/images/irmao-teofilo.png"
                alt="Irmão Teófilo"
                className="relative h-24 w-24 rounded-full border-4 border-amber-500 object-cover shadow-xl sm:h-28 sm:w-28 lg:h-32 lg:w-32"
              />
            </div>

            <p className="mt-4 text-xs font-bold uppercase tracking-[0.22em] text-amber-700">
              Manual Católico
            </p>

            <h2 className="mt-2 font-serif text-2xl font-bold leading-tight text-stone-900 sm:text-3xl">
              A paz de Cristo, meu irmão!
            </h2>

            <p className="mt-2 max-w-md text-sm leading-relaxed text-stone-600 sm:text-base">
              {mode === "register"
                ? "É uma alegria recebê-lo. Crie sua conta para iniciar sua caminhada conosco."
                : "Seja novamente bem-vindo. Entre para continuar sua caminhada de fé."}
            </p>
          </div>

          {/* Alternância Login / Cadastro */}
          <div className="mt-6 grid grid-cols-2 rounded-2xl border border-stone-200 bg-stone-100 p-1">
            <button
              type="button"
              

onClick={() => {
  setMode("register");
  setError("");
  setSuccess("");
  setPassword("");
  setShowPassword(false);
  setShowResendVerification(false);
}}


              className={`rounded-xl px-3 py-2.5 text-sm font-bold transition-all ${
                mode === "register"
                  ? "bg-white text-amber-800 shadow-sm"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              Criar conta
            </button>

            <button
              type="button"
              onClick={() => {
  setMode("login");
  setError("");
  setSuccess("");
  setPassword("");
  setShowPassword(false);
  setShowResendVerification(false);
}}
              className={`rounded-xl px-3 py-2.5 text-sm font-bold transition-all ${
                mode === "login"
                  ? "bg-white text-amber-800 shadow-sm"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              Entrar
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            className="mt-5 space-y-4"
          >
            {mode === "register" && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-stone-600"
                >
                  Seu nome
                </label>

                <div className="relative">
                  <User className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-amber-700" />

                  <input
                    id="auth-name"
                    type="text"
                    placeholder="Como devemos chamar você?"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    className="min-h-12 w-full rounded-xl border-2 border-stone-200 bg-white py-3 pl-12 pr-4 text-sm text-stone-900 outline-none transition-all placeholder:text-stone-400 focus:border-amber-500 focus:shadow-[0_0_18px_rgba(245,158,11,0.25)] sm:min-h-14 sm:text-base"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-stone-600"
              >
                Seu e-mail
              </label>

              <div className="relative">
                <Mail className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-amber-700" />

                <input
                  id="auth-email"
                  type="email"
                  placeholder="seuemail@exemplo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  className="min-h-12 w-full rounded-xl border-2 border-stone-200 bg-white py-3 pl-12 pr-4 text-sm text-stone-900 outline-none transition-all placeholder:text-stone-400 focus:border-amber-500 focus:shadow-[0_0_18px_rgba(245,158,11,0.25)] sm:min-h-14 sm:text-base"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-stone-600"
              >
                Sua senha
              </label>

              <div className="relative">
                <Lock className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-amber-700" />

                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  placeholder={
                    mode === "register"
                      ? "Crie uma senha com pelo menos 6 caracteres"
                      : "Digite sua senha"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={
                    mode === "register"
                      ? "new-password"
                      : "current-password"
                  }
                  className="min-h-12 w-full rounded-xl border-2 border-stone-200 bg-white py-3 pl-12 pr-14 text-sm text-stone-900 outline-none transition-all placeholder:text-stone-400 focus:border-amber-500 focus:shadow-[0_0_18px_rgba(245,158,11,0.25)] sm:min-h-14 sm:text-base"
                  required
                  minLength={6}
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword(
                      (currentValue) => !currentValue
                    )
                  }
                  className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-amber-50 hover:text-amber-800"
                  title={
                    showPassword
                      ? "Ocultar senha"
                      : "Mostrar senha"
                  }
                  aria-label={
                    showPassword
                      ? "Ocultar senha"
                      : "Mostrar senha"
                  }
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>



            
{error && (
  <p
    role="alert"
    className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
  >
    {error}
  </p>
)}

{mode === "login" && showResendVerification && (
  <button
    type="button"
    onClick={handleResendVerification}
    disabled={resendingVerification || loading}
    className="min-h-12 w-full rounded-xl border-2 border-amber-500 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900 transition-all hover:bg-amber-100 disabled:pointer-events-none disabled:opacity-60 sm:min-h-14 sm:text-base"
  >
    {resendingVerification
      ? "Reenviando confirmação..."
      : "Reenviar e-mail de confirmação"}
  </button>
)}





{success && (
  <p
    role="status"
    className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700"
  >
    {success}
  </p>
)}


            <button
              type="submit"
              disabled={loading}
              className="min-h-12 w-full rounded-xl border border-yellow-300 bg-linear-to-r from-amber-600 via-yellow-400 to-amber-600 px-4 py-3 text-sm font-bold text-stone-950 shadow-[0_0_22px_rgba(245,158,11,0.45)] transition-all duration-300 hover:scale-[1.01] hover:shadow-[0_0_30px_rgba(245,158,11,0.65)] active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60 disabled:shadow-none sm:min-h-14 sm:text-base"
            >
              {loading
                ? "Aguarde..."
                : mode === "register"
                  ? "Criar minha conta"
                  : "Entrar no Manual Católico"}
            </button>
          </form>

          <div className="mt-5 text-center">
            <p className="text-sm text-stone-600">
              {mode === "register"
                ? "Já faz parte da nossa família?"
                : "Ainda não faz parte da nossa família?"}
            </p>

            <button
              type="button"
              onClick={changeMode}
              className="mt-1 font-bold text-amber-800 underline decoration-amber-400 underline-offset-4 transition-colors hover:text-amber-600"
            >
              {mode === "register"
                ? "Entrar na minha conta"
                : "Criar minha conta"}
            </button>
          </div>

          <div className="mt-6 border-t border-stone-200 pt-5 text-center">
            <p className="font-serif text-sm italic text-stone-600 sm:text-base">
              “Eu sou o Caminho, a Verdade e a Vida.”
            </p>

            <p className="mt-1 text-xs font-bold uppercase tracking-widest text-amber-800">
              João 14,6
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}