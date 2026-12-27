# Run and host it

## With Docker

```
docker build -t live-train-status .
docker run --rm -p 8000:8000 live-train-status
```

Open <http://localhost:8000>. There is no API key, database or configuration.

To run it from source, follow the
[README](https://github.com/avinashgbhosale/live-train-status#run-it).

## Put it online

GitHub Pages hosts these documents but cannot host the app. Pages serves fixed files only, and the
app needs a running server. RailYatri's live status pages do not let other sites read them from a
browser, and the server also caches replies so that many viewers do not become many requests.

Any host that runs a Docker container works. It needs:

- port 8000 reachable from outside, normally behind the host's HTTPS address. Without HTTPS the
  app cannot be installed on a phone and shows no notifications
- outgoing access to `railyatri.in` and its subdomains
- one instance if possible, since each instance has its own cache and its own limit of 24 requests at a
  time to RailYatri
- about 512 MB of memory. A full cache of live status pages takes about 330 MB
- replies that may take 2 minutes, set at the host or its proxy. The district map takes about a minute around Mumbai
- a limit on requests per visitor, set at the host or its proxy, because the app has none

!!! warning "Permission"
    The app reads RailYatri's public pages, which suits personal use. Get RailYatri's permission or
    switch to a licensed data provider before running a public or commercial service.

## These documents

`.github/workflows/docs.yml` publishes this site each time `docs/` changes on `main`. It needs Pages
turned on once: in the repository, open **Settings**, then **Pages**, and set **Source** to **GitHub
Actions**. Then run the **Documentation** workflow from the **Actions** tab. Until then the workflow
skips publishing.

To preview changes:

```
pip install -r requirements-docs.txt
mkdocs serve -a localhost:8001
```
