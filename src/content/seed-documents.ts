import type { ContentDocument } from "@/types/content";

export const SEED_DOCUMENTS: ContentDocument[] = [
  {
    id: "seed-continuous-growth",
    slug: "surekli-buyume-ve-e",
    title: "Sürekli büyüme ve e",
    project: "Matematik",
    tags: ["e", "limit", "bileşik faiz", "LaTeX"],
    createdAt: "2026-08-02T07:00:00.000Z",
    updatedAt: "2026-08-02T07:00:00.000Z",
    messages: [
      {
        id: "seed-growth-q1",
        role: "user",
        sourceType: "manual",
        createdAt: "2026-08-02T07:00:00.000Z",
        plainText: "Bir büyüklük sonsuz küçük zaman aralıklarında kendi anlık değeri oranında büyürse neden e ortaya çıkar?",
        html: "<p>Bir büyüklük sonsuz küçük zaman aralıklarında kendi anlık değeri oranında büyürse neden <strong>e</strong> ortaya çıkar?</p>",
      },
      {
        id: "seed-growth-a1",
        role: "assistant",
        sourceType: "manual",
        createdAt: "2026-08-02T07:00:01.000Z",
        plainText: "Ayrık bileşik büyüme n parçaya bölündüğünde (1 + 1/n)^n olur. n sonsuza giderken limit e'dir.",
        html: `
          <p>Bir yıllık toplam büyüme oranını <em>n</em> eşit parçaya bölersen her adımda mevcut değer şu çarpanla büyür:</p>
          <div>\\[1 + \\frac{1}{n}\\]</div>
          <p>Bu işlem yıl boyunca <em>n</em> kez tekrarlandığı için:</p>
          <div>\\[P_n = P_0\\left(1 + \\frac{1}{n}\\right)^n\\]</div>
          <p>Adım aralığı sonsuz küçüldüğünde ortaya çıkan limit:</p>
          <div>\\[e = \\lim_{n \\to \\infty} \\left(1 + \\frac{1}{n}\\right)^n\\]</div>
          <table>
            <thead><tr><th>n</th><th>Çarpan</th></tr></thead>
            <tbody>
              <tr><td>1</td><td>2.0000</td></tr>
              <tr><td>2</td><td>2.2500</td></tr>
              <tr><td>12</td><td>2.6130</td></tr>
              <tr><td>365</td><td>2.7146</td></tr>
            </tbody>
          </table>
        `,
      },
    ],
  },
  {
    id: "seed-nginx-local-https",
    slug: "nginx-local-https",
    title: "Nginx ile local HTTPS",
    project: "DevOps",
    tags: ["nginx", "mkcert", "https", "ubuntu"],
    createdAt: "2026-08-01T18:00:00.000Z",
    updatedAt: "2026-08-01T18:00:00.000Z",
    messages: [
      {
        id: "seed-nginx-q1",
        role: "user",
        sourceType: "manual",
        createdAt: "2026-08-01T18:00:00.000Z",
        plainText: "calibre.test alan adını localhost üzerinde HTTPS ile nasıl açabilirim?",
        html: "<p><code>calibre.test</code> alan adını localhost üzerinde HTTPS ile nasıl açabilirim?</p>",
      },
      {
        id: "seed-nginx-a1",
        role: "assistant",
        sourceType: "manual",
        createdAt: "2026-08-01T18:00:01.000Z",
        plainText: "Hosts kaydı ekleyin, mkcert ile sertifika üretin ve Nginx server bloğunu yapılandırın.",
        html: `
          <p>Önce alan adını loopback adresine bağla:</p>
          <pre><code class="language-bash">echo "127.0.0.1 calibre.test" | sudo tee -a /etc/hosts</code></pre>
          <p>Ardından sertifikayı üret:</p>
          <pre><code class="language-bash">mkcert -install
mkcert calibre.test</code></pre>
          <p>Nginx yapılandırmasında sertifika ve ters proxy hedefini tanımla:</p>
          <pre><code class="language-nginx">server {
    listen 443 ssl;
    server_name calibre.test;

    ssl_certificate     /path/calibre.test.pem;
    ssl_certificate_key /path/calibre.test-key.pem;

    location / {
        proxy_pass http://127.0.0.1:8083;
    }
}</code></pre>
        `,
      },
    ],
  },
];
