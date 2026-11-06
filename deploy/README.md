# Puesta en producción (EC2 + systemd + nginx)

El front corre en su propia EC2 **t4g.micro (Graviton, ARM64, 1 GB)**, sin Docker: Next.js en modo `standalone` como servicio de systemd, con nginx delante como reverse proxy.

No se puede servir como sitio estático: hay rutas dinámicas (`/recetas/[id]`, `/panel/[establecimientoId]/…`, `[...resto]`) que Next renderiza en el server.

Cada push a `main` dispara el pipeline de GitHub Actions: lint, build, e2e y, si todo pasa, buildea el release en un runner ARM y lo deploya por SSH.

## Cómo funciona

```
push a main
  └─ build-and-test (GitHub)   lint + build + e2e
      └─ deploy       (GitHub, runner arm64)
            ├─ npm ci && npm run build        (con las NEXT_PUBLIC_* de producción)
            ├─ empaqueta .next/standalone + public + .next/static en release.tar.gz
            └─ ssh deploy@EC2 sudo /usr/local/bin/agrotours-web-deploy <sha> < release.tar.gz
                  ├─ descomprime en /opt/agrotours-web/releases/<sha>  (como agrotours-web, no root)
                  ├─ mueve el symlink current → ese release (y previous → el anterior)
                  ├─ systemctl restart agrotours-web
                  ├─ espera hasta 60 s a que responda en 127.0.0.1:3000
                  └─ si no responde: imprime los logs y vuelve solo al release anterior
```

```
Internet ──443──▶ nginx (EC2) ──▶ 127.0.0.1:3000 ──▶ node server.js (agrotours-web)
                                                     El navegador habla directo con el backend, Firebase y Mercado Pago.
```

| Archivo del repo | Dónde se instala | Quién lo usa |
|---|---|---|
| `.github/workflows/github-actions.yml` | — | GitHub Actions, en cada push |
| `next.config.ts` (`output: "standalone"`) | — | el build |
| `deploy/agrotours-web-deploy.sh` | `/usr/local/bin/agrotours-web-deploy` | el pipeline, por SSH |
| `deploy/agrotours-web.service` | `/etc/systemd/system/agrotours-web.service` | systemd |
| `deploy/nginx-agrotours-web.conf` | `/etc/nginx/conf.d/agrotours-web.conf` | nginx |

El script, el unit y la config de nginx se copian a mano una vez. Si cambian en el repo, hay que volver a copiarlos (ver [Mantenimiento](#mantenimiento)).

### Por qué se buildea en el runner y no en la instancia

Con 1 GB, `next build` en la t4g.micro se queda sin memoria. El runner es `ubuntu-24.04-arm` porque el standalone trae binarios nativos (`sharp`, que usa `next/image`): armado en x86 no anda en Graviton.

### Modelo de seguridad

Igual que en el backend: el usuario `deploy` no tiene sudo libre. Solo puede ejecutar `sudo /usr/local/bin/agrotours-web-deploy <sha>`, un script de root que el pipeline no puede modificar.

Hay una diferencia con el back que conviene tener presente: allá el pipeline solo manda un sha y la imagen sale de GHCR; acá **el artefacto viaja por el SSH**. Si se filtra la clave, alguien podría deployar un front armado por él. Lo que lo acota:

- El tarball se descomprime y se ejecuta como `agrotours-web`, un usuario sin shell, sin sudo y con el unit endurecido (`ProtectSystem=strict`, `NoNewPrivileges`…). No puede tomar la instancia: solo puede cambiar lo que sirve el sitio.
- La clave es exclusiva del deploy y los secrets solo existen en el environment `production`, limitado a `main`.
- El script valida que el argumento sea un sha, limita el tamaño del tarball y exige que traiga `server.js`.

## 1. Instancia y red

1. Lanzá una **t4g.micro** con **Amazon Linux 2023 arm64**.
2. Asignale una **Elastic IP**. Sin IP fija, la dirección cambia cada vez que se para la instancia y el deploy deja de encontrarla.
3. Security group:
   - **22 (SSH)**: abierto, porque las IPs de los runners de GitHub cambian. Lo protege la clave.
   - **80 / 443**: abiertos, para nginx.
   - **3000**: cerrado. Igualmente Node escucha solo en `127.0.0.1`.
4. En el DNS, apuntá `agrotours.com.ar` y `www.agrotours.com.ar` (registros A) a la Elastic IP del front. `api.agrotours.com.ar` va a la Elastic IP **del back**. certbot necesita que el DNS ya resuelva para emitir el certificado.

## 2. Configurar la EC2 (una sola vez)

### Swap

1 GB es justo para Node + nginx + el sistema. Un swap de 1 GB evita que el OOM killer tire el servicio en un pico:

```bash
sudo dd if=/dev/zero of=/swapfile bs=1M count=1024
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile swap swap defaults 0 0' | sudo tee -a /etc/fstab
```

### Node y nginx

```bash
sudo dnf install -y nodejs22 nginx
node --version     # tiene que ser 22.x, el mismo major que el job deploy
sudo systemctl enable --now nginx
```

Si `node` no queda en `/usr/bin/node`, ajustá `ExecStart` en el unit (`readlink -f "$(command -v node)"`). Si en algún momento se cambia el major, hay que cambiarlo en los dos lados: el `node-version` del job `deploy` y el paquete de la EC2.

### Usuarios, carpetas, script y servicio

Copiá a la instancia la carpeta `deploy/` (por ejemplo con `scp` a tu home), y desde ahí ejecutá:

```bash
# Usuario que corre Next: sin login ni home
sudo useradd --system --no-create-home --shell /sbin/nologin agrotours-web

# Usuario del pipeline
sudo useradd --create-home deploy
sudo -u deploy mkdir -p /home/deploy/.ssh
sudo chmod 700 /home/deploy/.ssh

sudo install -d -m 755 /opt/agrotours-web /opt/agrotours-web/releases
sudo install -m 755 agrotours-web-deploy.sh /usr/local/bin/agrotours-web-deploy
sudo install -m 644 agrotours-web.service /etc/systemd/system/agrotours-web.service
sudo systemctl daemon-reload
sudo systemctl enable agrotours-web    # arranca recién con el primer deploy

# Permitir que deploy ejecute SOLO el script (el script valida el argumento)
echo 'deploy ALL=(root) NOPASSWD: /usr/local/bin/agrotours-web-deploy *' | sudo tee /etc/sudoers.d/agrotours-web-deploy
sudo chmod 440 /etc/sudoers.d/agrotours-web-deploy
sudo visudo -c
```

No hace falta archivo de configuración: el front no tiene variables de servidor y las `NEXT_PUBLIC_*` se fijan en el build. El unit lee `/etc/agrotours-web/agrotours-web.env` si existe, para cuando aparezca alguna.

### nginx y HTTPS

```bash
sudo install -m 644 nginx-agrotours-web.conf /etc/nginx/conf.d/agrotours-web.conf
sudo nginx -t && sudo systemctl reload nginx

sudo dnf install -y certbot python3-certbot-nginx
sudo certbot --nginx -d agrotours.com.ar -d www.agrotours.com.ar
```

`certbot` agrega el bloque de 443 y la redirección desde 80, y deja instalado un timer que renueva solo (`systemctl list-timers | grep certbot`).

## 3. Clave SSH del pipeline

Generá una clave **distinta de la del backend**, sin passphrase:

```bash
ssh-keygen -t ed25519 -f agrotours-web-deploy -N "" -C "github-actions-front"
```

En la EC2, instalá la parte pública para el usuario `deploy`:

```bash
sudo tee /home/deploy/.ssh/authorized_keys < agrotours-web-deploy.pub
sudo chown deploy:deploy /home/deploy/.ssh/authorized_keys
sudo chmod 600 /home/deploy/.ssh/authorized_keys
```

Sacá la huella del host para `EC2_KNOWN_HOSTS`:

```bash
ssh-keyscan -t ed25519 <ELASTIC_IP>
```

Probá desde tu máquina:

```bash
ssh -i agrotours-web-deploy deploy@<ELASTIC_IP> sudo /usr/local/bin/agrotours-web-deploy
```

Tiene que fallar con `Uso: agrotours-web-deploy <sha completo del commit> …`. Eso confirma que el SSH y el sudo andan.

## 4. Configurar GitHub

En **Settings → Environments** del repo del front, creá el environment `production`:

| Tipo | Nombre | Valor |
|---|---|---|
| Secret | `EC2_SSH_KEY` | contenido completo del archivo `agrotours-web-deploy` (la clave privada) |
| Secret | `EC2_KNOWN_HOSTS` | salida de `ssh-keyscan` del paso 3 |
| Variable | `EC2_HOST` | la Elastic IP del front |
| Variable | `NEXT_PUBLIC_API_URL` | `https://api.agrotours.com.ar` (sin `/` final) |
| Variable | `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | la VAPID key de Firebase Cloud Messaging |
| Variable | `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY` | la key de Maps Embed, restringida por referrer al dominio del front |
| Variable | `NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY` | la public key de **producción** de Mercado Pago |

Las demás `NEXT_PUBLIC_FIREBASE_*` ya están como variables del repo (las usa el job de CI). Si producción usa otro proyecto de Firebase, cargalas también en el environment: una variable del environment pisa a la del repo con el mismo nombre.

Las `NEXT_PUBLIC_*` terminan dentro del JS que baja el navegador: no son secretos y por eso van como **variables**, no como secrets. Cambiar una requiere un deploy nuevo (re-run del job o un push), no alcanza con reiniciar el servicio.

En el mismo environment:

- **Deployment branches**: limitá a `main`.
- **Required reviewers** (opcional): cada deploy espera la aprobación manual de alguien.

Una vez cargados los secrets, borrá la clave privada de tu máquina o guardala en un gestor de contraseñas.

## 5. Coordinar con el backend

En `/etc/agrotours/agrotours.env` de la EC2 del back:

- `FRONT_URL` = `https://agrotours.com.ar`, sin `/` final. Lo usa para los links de los mails.
- Los retornos de Mercado Pago (`MP_OAUTH_FRONT_RETORNO_URL`, `MP_CHECKOUT_BACK_URL`) tienen que apuntar a `https://agrotours.com.ar`.
- El nginx del back tiene que atender `api.agrotours.com.ar` con su propio certificado.
CORS no requiere nada: hoy el back acepta cualquier origen (no usa cookies, el token viaja en `Authorization`). Si algún día se restringe, se hace del lado del back.

Después: `cd /opt/agrotours && sudo docker compose up -d --force-recreate backend`.

En Firebase Console → Authentication → **Authorized domains**, agregá `agrotours.com.ar` y `www.agrotours.com.ar`; si no, el login falla.

## 6. Primer deploy

Hacé push o mergeá a `main` y seguí el job **Deploy to EC2** en Actions. En la EC2:

```bash
systemctl status agrotours-web
sudo journalctl -u agrotours-web -f
```

## Operación

| Qué | Comando |
|---|---|
| Estado del servicio | `systemctl status agrotours-web` |
| Logs en vivo | `sudo journalctl -u agrotours-web -f` |
| Últimos logs | `sudo journalctl -u agrotours-web -n 200` |
| Reiniciar | `sudo systemctl restart agrotours-web` |
| Versión deployada | `readlink /opt/agrotours-web/current` |
| Versión anterior | `readlink /opt/agrotours-web/previous` |
| Releases en la instancia | `ls -lt /opt/agrotours-web/releases` |
| Logs de nginx | `sudo tail -f /var/log/nginx/error.log` |

### Volver a la versión anterior

Si el release nuevo no responde, el script ya vuelve solo al anterior. Para volver a mano (por un bug que no rompe el arranque):

```bash
sudo /usr/local/bin/agrotours-web-deploy "$(basename "$(readlink /opt/agrotours-web/previous)")" < /dev/null
```

Sirve con cualquiera de los últimos 5 releases que quedan en `/opt/agrotours-web/releases`. Uno más viejo hay que volver a deployarlo desde Actions (re-run del job de ese commit).

## Mantenimiento

Estos archivos no los actualiza el pipeline. Si cambian en el repo:

- **Script de deploy**
  ```bash
  sudo install -m 755 agrotours-web-deploy.sh /usr/local/bin/agrotours-web-deploy
  ```
- **Unit de systemd**
  ```bash
  sudo install -m 644 agrotours-web.service /etc/systemd/system/agrotours-web.service
  sudo systemctl daemon-reload && sudo systemctl restart agrotours-web
  ```
- **nginx**: no lo reinstales con `install`, porque pisarías lo que agregó certbot. Pasá el cambio a mano a `/etc/nginx/conf.d/agrotours-web.conf` y `sudo nginx -t && sudo systemctl reload nginx`.
- **Una `NEXT_PUBLIC_*` nueva en el código**: sumala al `env:` del job `deploy` y como variable en GitHub. Si falta, el build no falla: queda `undefined` en el navegador.

## Probar el release en local

```bash
npm run build
cp -r public .next/standalone/public
cp -r .next/static .next/standalone/.next/static
cd .next/standalone && PORT=3000 HOSTNAME=127.0.0.1 node server.js
```

En una PC x86 o Windows esto arma binarios de esa plataforma: sirve para probar, no para copiar a la EC2.

## Problemas comunes

| Síntoma | Causa probable |
|---|---|
| `Host key verification failed` | `EC2_KNOWN_HOSTS` no coincide; la instancia se recreó o cambió la IP |
| `Permission denied (publickey)` | `authorized_keys` mal instalado (dueño o permisos) o `EC2_SSH_KEY` incompleto |
| `sudo: a password is required` | falta `/etc/sudoers.d/agrotours-web-deploy` o el script no está en `/usr/local/bin/` |
| `Ya hay un deploy en curso` | otro deploy tiene el lock; esperá o revisá que no haya quedado colgado |
| `El front no respondió en 60s` | ver los logs que imprime el job: suele ser el `ExecStart` con una ruta de node incorrecta o un major de Node distinto |
| `Main process exited, code=killed, status=9/KILL` | OOM: revisá que esté el swap y bajá `--max-old-space-size` |
| 502 Bad Gateway | el servicio está caído: `systemctl status agrotours-web` |
| El login con Firebase falla en producción | falta el dominio en *Authorized domains* |
| Las llamadas al back fallan | `NEXT_PUBLIC_API_URL` mal cargada o sin `https://` (mixed content); re-deployar después de corregirla |
| Imágenes de `next/image` rotas | `sharp` armado para otra arquitectura: el job `deploy` tiene que correr en `ubuntu-24.04-arm` |

## Pendientes

- Más adelante: reemplazar SSH por OIDC + SSM para no exponer el puerto 22, y que la instancia baje el artefacto en vez de recibirlo.
