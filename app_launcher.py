#!/usr/bin/env python3
"""Windows desktop launcher for the Noir Studio web application."""

import ctypes
import json
import os
import queue
import re
import subprocess
import sys
import tempfile
import threading
import tkinter as tk
import webbrowser
from ctypes import wintypes
from http.server import ThreadingHTTPServer
from pathlib import Path
from tkinter import messagebox, ttk
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

import server


APP_NAME = "Noir Studio"
WINDOW_TITLE = "Noir Studio"
APP_VERSION = "1.0.0"
LATEST_RELEASE_API = "https://api.github.com/repos/viniciusprogrammerpy-hub/video_generator/releases/latest"
RELEASES_PATH_PREFIX = "/viniciusprogrammerpy-hub/video_generator/releases/"
WINDOW_BACKGROUND = "#111115"
PANEL_BACKGROUND = "#1c1c22"
MUTED_FOREGROUND = "#a8a5ae"
ACCENT = "#c3f261"
CONFIG_DIR = Path(os.environ.get("APPDATA", Path.home())) / "NoirStudio"
KEY_FILE = CONFIG_DIR / "gemini.dpapi"


def parse_version(value):
    match = re.fullmatch(r"v?(\d+)\.(\d+)\.(\d+)", value.strip())
    if not match:
        raise ValueError("A versão publicada não usa o formato esperado X.Y.Z.")
    return tuple(int(part) for part in match.groups())


def fetch_latest_release():
    request = Request(
        LATEST_RELEASE_API,
        headers={
            "Accept": "application/vnd.github+json",
            "User-Agent": f"NoirStudio/{APP_VERSION}",
        },
    )
    try:
        with urlopen(request, timeout=10) as response:
            release = json.loads(response.read(1024 * 1024))
    except HTTPError as error:
        if error.code == 404:
            error.close()
            return None
        raise
    tag = release.get("tag_name") if isinstance(release, dict) else None
    download_url = release.get("html_url") if isinstance(release, dict) else None
    if not isinstance(tag, str) or not isinstance(download_url, str):
        raise ValueError("A versão publicada não contém os dados necessários.")
    version = parse_version(tag)
    parsed_url = urlsplit(download_url)
    if (
        parsed_url.scheme != "https"
        or parsed_url.hostname != "github.com"
        or parsed_url.username
        or not parsed_url.path.startswith(RELEASES_PATH_PREFIX)
    ):
        raise ValueError("O endereço da versão publicada não é confiável.")
    return {"tag": tag, "version": version, "url": download_url}


class DataBlob(ctypes.Structure):
    _fields_ = [
        ("cbData", wintypes.DWORD),
        ("pbData", ctypes.POINTER(ctypes.c_ubyte)),
    ]


def _windows_dpapi(data, protect):
    if sys.platform != "win32":
        raise OSError("A chave do aplicativo só pode ser protegida pelo Windows.")
    source_buffer = ctypes.create_string_buffer(data)
    source = DataBlob(
        len(data),
        ctypes.cast(source_buffer, ctypes.POINTER(ctypes.c_ubyte)),
    )
    destination = DataBlob()
    crypt32 = ctypes.WinDLL("crypt32", use_last_error=True)
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    if protect:
        function = crypt32.CryptProtectData
        function.argtypes = [
            ctypes.POINTER(DataBlob),
            wintypes.LPCWSTR,
            ctypes.POINTER(DataBlob),
            ctypes.c_void_p,
            ctypes.c_void_p,
            wintypes.DWORD,
            ctypes.POINTER(DataBlob),
        ]
    else:
        function = crypt32.CryptUnprotectData
        function.argtypes = [
            ctypes.POINTER(DataBlob),
            ctypes.POINTER(wintypes.LPWSTR),
            ctypes.POINTER(DataBlob),
            ctypes.c_void_p,
            ctypes.c_void_p,
            wintypes.DWORD,
            ctypes.POINTER(DataBlob),
        ]
    function.restype = wintypes.BOOL
    if not function(
        ctypes.byref(source),
        "Noir Studio Gemini API key" if protect else None,
        None,
        None,
        None,
        0x1,
        ctypes.byref(destination),
    ):
        raise ctypes.WinError(ctypes.get_last_error())
    try:
        return ctypes.string_at(destination.pbData, destination.cbData)
    finally:
        kernel32.LocalFree.argtypes = [ctypes.c_void_p]
        kernel32.LocalFree.restype = ctypes.c_void_p
        kernel32.LocalFree(destination.pbData)


def load_saved_key():
    if not KEY_FILE.exists():
        return ""
    encrypted = KEY_FILE.read_bytes()
    return _windows_dpapi(encrypted, protect=False).decode("utf-8").strip()


def save_key(value):
    encrypted = _windows_dpapi(value.strip().encode("utf-8"), protect=True)
    CONFIG_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=CONFIG_DIR, delete=False) as temporary:
        temporary.write(encrypted)
        temporary_path = Path(temporary.name)
    os.replace(temporary_path, KEY_FILE)


def find_browser():
    program_files = [
        os.environ.get("PROGRAMFILES", ""),
        os.environ.get("PROGRAMFILES(X86)", ""),
        os.environ.get("LOCALAPPDATA", ""),
    ]
    candidates = []
    for folder in filter(None, program_files):
        root = Path(folder)
        candidates.extend([
            root / "Microsoft/Edge/Application/msedge.exe",
            root / "Google/Chrome/Application/chrome.exe",
            root / "Programs/Microsoft Edge/msedge.exe",
            root / "Google/Chrome/Application/chrome.exe",
        ])
    return next((str(path) for path in candidates if path.is_file()), None)


def open_studio(url, parent):
    browser = find_browser()
    if browser:
        try:
            subprocess.Popen(
                [browser, f"--app={url}"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                close_fds=True,
            )
            return
        except OSError as error:
            messagebox.showwarning(
                APP_NAME,
                f"Não foi possível abrir o modo de aplicativo do navegador: {error}\n\n"
                "O site será aberto no navegador padrão.",
                parent=parent,
            )
    if not webbrowser.open(url):
        messagebox.showerror(
            APP_NAME,
            "Não foi possível abrir o navegador. Copie este endereço:\n" + url,
            parent=parent,
        )


class DesktopApp:
    def __init__(self, root):
        self.root = root
        self.httpd = None
        self.api_key = ""
        self.url = ""
        self.status = tk.StringVar(value="Iniciando o Noir Studio")
        self.status_detail = tk.StringVar(value="Preparando o estúdio neste computador")
        self.update_status = tk.StringVar(value=f"Noir Studio v{APP_VERSION} · Atualizações pelo GitHub")
        self.status_dot = None
        self.update_button = None
        self.update_results = queue.Queue()
        self.closing = False
        self._start_local_server()
        self._build_window()
        self.root.protocol("WM_DELETE_WINDOW", self.close)
        self.root.after(150, self._load_key)
        self.root.after(100, self._poll_update_results)

    def _start_local_server(self):
        try:
            port = int(os.environ.get("NOIR_STUDIO_PORT", "0"))
        except ValueError as error:
            raise OSError("NOIR_STUDIO_PORT precisa ser um número de porta válido.") from error
        if not 0 <= port <= 65535:
            raise OSError("NOIR_STUDIO_PORT precisa estar entre 0 e 65535.")
        self.httpd = ThreadingHTTPServer(("127.0.0.1", port), server.StudioHandler)
        self.httpd.daemon_threads = True
        self.url = f"http://127.0.0.1:{self.httpd.server_port}/"
        self.thread = threading.Thread(
            target=self.httpd.serve_forever,
            name="NoirStudioHTTP",
            daemon=True,
        )
        self.thread.start()

    def _build_window(self):
        self.root.title(WINDOW_TITLE)
        self.root.geometry("600x370")
        self.root.minsize(600, 370)
        self.root.resizable(False, False)
        self.root.configure(bg=WINDOW_BACKGROUND)

        style = ttk.Style(self.root)
        style.theme_use("clam")
        style.configure(
            "Noir.TButton",
            background="#c3f261",
            foreground="#191c14",
            font=("Segoe UI", 10, "bold"),
            padding=(12, 8),
        )
        style.map("Noir.TButton", background=[("active", "#d1fa7c")])
        style.configure(
            "Secondary.TButton",
            background="#29282f",
            foreground="#f0eef2",
            font=("Segoe UI", 9),
            padding=(9, 6),
        )
        style.configure(
            "Noir.TLabel",
            background=WINDOW_BACKGROUND,
            foreground="#f0eef2",
            font=("Segoe UI", 10),
        )
        style.configure(
            "Muted.TLabel",
            background=WINDOW_BACKGROUND,
            foreground="#aaa6b0",
            font=("Segoe UI", 9),
        )

        header = tk.Canvas(
            self.root,
            height=150,
            background=WINDOW_BACKGROUND,
            highlightthickness=0,
            borderwidth=0,
        )
        header.pack(fill="x")
        for index in range(108):
            ratio = index / 107
            start = (24, 24, 30)
            end = (41, 36, 48)
            color = "#" + "".join(
                f"{round(left + (right - left) * ratio):02x}"
                for left, right in zip(start, end)
            )
            x1 = round(index * 600 / 108)
            x2 = round((index + 1) * 600 / 108)
            header.create_rectangle(x1, 0, x2, 150, fill=color, outline=color)
        header.create_oval(456, -76, 624, 92, outline="#536238", width=2)
        header.create_oval(483, -49, 597, 65, outline="#47552d", width=1)
        header.create_oval(523, -9, 557, 25, fill="#c3f261", outline="")
        header.create_oval(20, 22, 46, 48, fill=ACCENT, outline="")
        header.create_text(
            32, 35, text="N", fill="#17191a", font=("Segoe UI", 13, "bold"),
        )
        header.create_text(
            59, 29, anchor="w", text="NOIR STUDIO",
            fill="#f3f0f5", font=("Segoe UI", 10, "bold"),
        )
        header.create_text(
            28, 86, anchor="w", text="Seu estúdio de Shorts",
            fill="#ffffff", font=("Segoe UI", 20, "bold"),
        )
        header.create_text(
            30, 116, anchor="w",
            text="Roteiros, imagens e vídeos em um só lugar.",
            fill="#c2bdc9", font=("Segoe UI", 10),
        )

        body = tk.Frame(self.root, bg=WINDOW_BACKGROUND, padx=26, pady=18)
        body.pack(fill="both", expand=True)
        status_panel = tk.Frame(
            body, bg=PANEL_BACKGROUND, padx=14, pady=11,
            highlightbackground="#302f37", highlightthickness=1,
        )
        status_panel.pack(fill="x")
        self.status_dot = tk.Canvas(
            status_panel, width=14, height=14, bg=PANEL_BACKGROUND,
            highlightthickness=0, borderwidth=0,
        )
        self.status_dot.pack(side="left", padx=(0, 10))
        self.status_dot.create_oval(3, 3, 11, 11, fill="#dfa862", outline="")
        status_copy = tk.Frame(status_panel, bg=PANEL_BACKGROUND)
        status_copy.pack(side="left", fill="x", expand=True)
        tk.Label(
            status_copy, textvariable=self.status, bg=PANEL_BACKGROUND,
            fg="#f0eef2", font=("Segoe UI", 10, "bold"), anchor="w",
        ).pack(fill="x")
        tk.Label(
            status_copy, textvariable=self.status_detail, bg=PANEL_BACKGROUND,
            fg=MUTED_FOREGROUND, font=("Segoe UI", 8), anchor="w",
        ).pack(fill="x", pady=(2, 0))

        buttons = tk.Frame(body, bg=WINDOW_BACKGROUND)
        buttons.pack(fill="x", pady=(16, 0))
        tk.Button(
            buttons,
            text="Abrir Noir Studio  ↗",
            command=self.open,
            bg=ACCENT,
            fg="#191c14",
            activebackground="#d2fa80",
            activeforeground="#191c14",
            font=("Segoe UI", 10, "bold"),
            relief="flat",
            borderwidth=0,
            cursor="hand2",
            padx=14,
            pady=10,
        ).pack(side="left", fill="x", expand=True)
        tk.Button(
            buttons,
            text="Configurar Gemini",
            command=self.configure_key,
            bg="#29282f",
            fg="#f0eef2",
            activebackground="#393740",
            activeforeground="#ffffff",
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            borderwidth=0,
            cursor="hand2",
            padx=12,
            pady=10,
        ).pack(side="left", padx=(9, 0))
        self.update_button = tk.Button(
            buttons,
            text="Procurar atualizações",
            command=self.check_for_updates,
            bg="#29282f",
            fg="#f0eef2",
            activebackground="#393740",
            activeforeground="#ffffff",
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            borderwidth=0,
            cursor="hand2",
            padx=12,
            pady=10,
        )
        self.update_button.pack(side="left", padx=(9, 0))

        footer = tk.Frame(body, bg=WINDOW_BACKGROUND)
        footer.pack(fill="x", pady=(12, 0))
        tk.Label(
            footer,
            textvariable=self.update_status,
            bg=WINDOW_BACKGROUND,
            fg=MUTED_FOREGROUND,
            font=("Segoe UI", 8),
            anchor="w",
        ).pack(side="left")
        tk.Button(
            footer,
            text="Encerrar",
            command=self.close,
            bg=WINDOW_BACKGROUND,
            fg="#aaa6b0",
            activebackground=WINDOW_BACKGROUND,
            activeforeground="#f0eef2",
            font=("Segoe UI", 8),
            relief="flat",
            borderwidth=0,
            cursor="hand2",
        ).pack(side="right")

    def _set_service_status(self, ready, title, detail):
        self.status.set(title)
        self.status_detail.set(detail)
        if self.status_dot:
            color = ACCENT if ready else "#dfa862"
            self.status_dot.itemconfigure(1, fill=color)

    def check_for_updates(self):
        self.update_button.configure(state=tk.DISABLED, text="Consultando...")
        self.update_status.set("Verificando a versão publicada no GitHub...")
        threading.Thread(
            target=self._check_for_updates_worker,
            name="NoirStudioUpdateCheck",
            daemon=True,
        ).start()

    def _check_for_updates_worker(self):
        try:
            release = fetch_latest_release()
        except (OSError, ValueError) as error:
            self.update_results.put((None, error))
            return
        self.update_results.put((release, None))

    def _poll_update_results(self):
        if self.closing:
            return
        try:
            release, error = self.update_results.get_nowait()
        except queue.Empty:
            self.root.after(100, self._poll_update_results)
            return
        self._finish_update_check(release=release, error=error)
        self.root.after(100, self._poll_update_results)

    def _finish_update_check(self, release=None, error=None):
        self.update_button.configure(state=tk.NORMAL, text="Procurar atualizações")
        if error:
            self.update_status.set("Não foi possível verificar atualizações. Confira sua conexão.")
            return
        if release is None:
            self.update_status.set("Nenhuma versão oficial foi publicada no GitHub ainda.")
            return
        if release["version"] <= parse_version(APP_VERSION):
            self.update_status.set(f"O Noir Studio está atualizado · v{APP_VERSION}")
            return
        self.update_status.set(f"Atualização disponível · {release['tag']}")
        if messagebox.askyesno(
            APP_NAME,
            f"A versão {release['tag']} está disponível.\n\nDeseja abrir a página oficial para baixar?",
            parent=self.root,
        ) and not webbrowser.open(release["url"]):
            messagebox.showerror(
                APP_NAME,
                "Não foi possível abrir a página de download:\n" + release["url"],
                parent=self.root,
            )

    def _load_key(self):
        env_key = os.environ.get("GEMINI_API_KEY", "").strip()
        try:
            self.api_key = env_key or load_saved_key()
        except (OSError, UnicodeDecodeError) as error:
            self._set_service_status(
                False,
                "Não foi possível ler a configuração Gemini",
                "Verifique a proteção da chave neste perfil do Windows.",
            )
            messagebox.showerror(
                APP_NAME,
                f"Falha ao ler a chave protegida no Windows: {error}",
                parent=self.root,
            )
        if self.api_key:
            os.environ["GEMINI_API_KEY"] = self.api_key
            self._set_service_status(
                True,
                "Gemini configurado",
                "Chave protegida neste perfil do Windows.",
            )
        else:
            self._set_service_status(
                False,
                "Gemini ainda não configurado",
                "Configure a chave de serviço para habilitar a geração.",
            )
            self.configure_key(initial=True)

    def configure_key(self, initial=False):
        dialog = tk.Toplevel(self.root)
        dialog.title("Configurar serviço Gemini")
        dialog.geometry("440x245")
        dialog.resizable(False, False)
        dialog.configure(bg=WINDOW_BACKGROUND)
        dialog.transient(self.root)
        dialog.grab_set()
        frame = ttk.Frame(dialog, padding=20)
        frame.pack(fill="both", expand=True)
        ttk.Label(
            frame,
            text="Chave do serviço Gemini",
            style="Noir.TLabel",
            font=("Segoe UI", 13, "bold"),
        ).pack(anchor="w")
        ttk.Label(
            frame,
            text=(
                "O administrador configura a chave do site uma vez. Ela será "
                "armazenada criptografada pelo Windows neste perfil e não será "
                "enviada ao código da página."
            ),
            style="Muted.TLabel",
            wraplength=380,
        ).pack(anchor="w", pady=(8, 14))
        key_value = tk.StringVar()
        key_entry = ttk.Entry(frame, textvariable=key_value, show="*", width=53)
        key_entry.pack(fill="x")

        def save():
            value = key_value.get().strip()
            if not value:
                messagebox.showerror(APP_NAME, "Informe a chave de serviço.", parent=dialog)
                return
            try:
                save_key(value)
            except OSError as error:
                messagebox.showerror(
                    APP_NAME,
                    f"Não foi possível proteger e salvar a chave: {error}",
                    parent=dialog,
                )
                return
            self.api_key = value
            os.environ["GEMINI_API_KEY"] = value
            self._set_service_status(
                True,
                "Gemini configurado",
                "Chave protegida neste perfil do Windows.",
            )
            key_value.set("")
            dialog.destroy()

        controls = ttk.Frame(frame)
        controls.pack(fill="x", pady=(15, 0))
        ttk.Button(
            controls,
            text="Salvar com proteção do Windows",
            style="Noir.TButton",
            command=save,
        ).pack(side="left")
        ttk.Button(
            controls,
            text="Cancelar",
            style="Secondary.TButton",
            command=dialog.destroy,
        ).pack(side="right")
        dialog.protocol("WM_DELETE_WINDOW", dialog.destroy)
        key_entry.focus_set()
        if initial:
            dialog.bind("<Escape>", lambda _event: dialog.destroy())
        self.root.wait_window(dialog)

    def open(self):
        open_studio(self.url, self.root)

    def close(self):
        self.closing = True
        if self.httpd:
            self.httpd.shutdown()
            self.httpd.server_close()
            self.httpd = None
        self.root.destroy()


def main():
    if sys.platform != "win32":
        raise SystemExit("O executável desktop é destinado ao Windows.")
    root = tk.Tk()
    try:
        DesktopApp(root)
    except OSError as error:
        messagebox.showerror(APP_NAME, f"Não foi possível iniciar o app local: {error}", parent=root)
        root.destroy()
        raise
    root.mainloop()


if __name__ == "__main__":
    main()
