# ATHAR product photo preview

The seller creates a listing with zero to three optional product photos, previews them and explicitly picks which appears first. The first selected image is the default; this is not an AI quality rating. In the market, the cover opens the product view with the remaining thumbnails. Default catalog illustrations remain in use for products without seller photos.

Only photos the seller can publish should be used. JPEG/PNG/WebP selections are converted to a bounded JPEG on-device; the backend validates the container, strips auxiliary metadata and stores the photos with the product in one transaction. Photo delivery is same-origin and only for visible public-demo listings. No external object store or paid service was added. Public images do increase the SQLite volume and transfer usage; production deployment must verify budget and backup first. The public demo still accepts fictional business and buyer data only.

Migration: `0004_product_photos.sql` is additive. On the integrated branch it should follow `0003_package_sizes.sql`. This preview contains no deployment or production rows.
