/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-a814c33d'], (function (workbox) { 'use strict';

  workbox.setCacheNameDetails({
    prefix: "osservatorio-energia-it-v1"
  });
  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "1087dd67da2b24c1efe1ad9e3042a62d"
  }, {
    "url": "pwa-512x512.png",
    "revision": "b6e670f4b433fd11ff4ba2ba950d05ea"
  }, {
    "url": "pwa-192x192.png",
    "revision": "0ac98de4380e2eeda97929a96f9dd47f"
  }, {
    "url": "index.html",
    "revision": "e0ceab7d4caa750af3835628f33d02db"
  }, {
    "url": "icon.svg",
    "revision": "2cd0f5c46c00da26fb89edece0432677"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "4c33d6b91a0d64734dda286aa23d29b6"
  }, {
    "url": "src/assets/images/italian_gas_network_1795901260181.jpg",
    "revision": "0216ef4b188393b93c823612bad24d23"
  }, {
    "url": "src/assets/images/hero_fuel_station_1795901258695.jpg",
    "revision": "9ed31612334cc78539b8b9d294ecc370"
  }, {
    "url": "src/assets/images/hero_energy_grid_1795901259058.jpg",
    "revision": "62de50d82f2f18ee1da9b01eebbf6aaf"
  }, {
    "url": "src/assets/images/crude_oil_maritime_1795901260849.jpg",
    "revision": "7fb05c539c7f4eafb728750af8143eee"
  }, {
    "url": "src/assets/images/abstract_energy_canvas_1795901260617.jpg",
    "revision": "c638e4f09688e8c45e1444eb47fb4b3f"
  }, {
    "url": "data/oil-max.json",
    "revision": "8bd182591cea9b705c1375e1927eb2d6"
  }, {
    "url": "data/oil-5y.json",
    "revision": "6bcbdb2f1ceffe5263fad25a896ef7bb"
  }, {
    "url": "data/oil-3mo.json",
    "revision": "d65989722544a6e10795fb92209a8531"
  }, {
    "url": "data/oil-1y.json",
    "revision": "98f7f67b4ebace5023cb0579e8f136e4"
  }, {
    "url": "data/oil-1mo.json",
    "revision": "e45dce0de0d5d259c898d7c0efcb3283"
  }, {
    "url": "data/oil-10y.json",
    "revision": "b0beb425912c670585fd404c0f2fd3e3"
  }, {
    "url": "data/market-offers.json",
    "revision": "d010c164bf05f426549be7c0dbb63c8b"
  }, {
    "url": "data/fuel-weekly.json",
    "revision": "6f1c740414e09ba09d774c85482581ce"
  }, {
    "url": "data/fuel-daily-mimit.json",
    "revision": "44bdae08f6ced881d47c26cd0659502d"
  }, {
    "url": "data/fuel-daily-mimit-history.json",
    "revision": "0b09ce5cefbaafbd6b7055ed7be03e95"
  }, {
    "url": "data/energy-market.json",
    "revision": "c1c73c2cec5784cdd90ef370c95106b8"
  }, {
    "url": "data/db-metadata.json",
    "revision": "3cfbe467d5c32f33f1ecb26d0b1b52a0"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/italian_gas_network_1795901260181-BST7bmsj.jpg",
    "revision": null
  }, {
    "url": "assets/index-DdzAGpCx.css",
    "revision": null
  }, {
    "url": "assets/index-CkYGioNv.js",
    "revision": null
  }, {
    "url": "assets/hero_fuel_station_1795901258695-CHao4SIt.jpg",
    "revision": null
  }, {
    "url": "assets/hero_energy_grid_1795901259058-CUYfFnjS.jpg",
    "revision": null
  }, {
    "url": "assets/crude_oil_maritime_1795901260849-DpEqB6r2.jpg",
    "revision": null
  }, {
    "url": "assets/abstract_energy_canvas_1795901260617-BaHZK2jr.jpg",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "4c33d6b91a0d64734dda286aa23d29b6"
  }, {
    "url": "icon.svg",
    "revision": "2cd0f5c46c00da26fb89edece0432677"
  }, {
    "url": "pwa-192x192.png",
    "revision": "0ac98de4380e2eeda97929a96f9dd47f"
  }, {
    "url": "pwa-512x512.png",
    "revision": "b6e670f4b433fd11ff4ba2ba950d05ea"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "1087dd67da2b24c1efe1ad9e3042a62d"
  }, {
    "url": "manifest.webmanifest",
    "revision": "724e44a7a2bfb7d2444d2c57d79641cd"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "osservatorio-energia-google-fonts",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "osservatorio-energia-gstatic-fonts",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/\/api\/.*/i, new workbox.NetworkFirst({
    "cacheName": "osservatorio-energia-api-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 20,
      maxAgeSeconds: 604800
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
