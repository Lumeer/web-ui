if (typeof lumeer_public_view_fce !== 'function') {
  // the only parameters the script reads and forwards; everything else of the hosting page is ignored
  const knownLanguages = ['en', 'cs', 'hu'];
  const idPattern = /^[0-9a-f]{24}$/i;
  const viewPattern = /^[0-9a-z_-]{1,64}$/i;
  const topPanelValues = ['true', 'false'];

  function lumeer_public_view_fce() {
    const isFullScreen = document.currentScript.getAttribute('data-fs');

    let element;
    if (isFullScreen === 'true') {
      element = createFullScreenElement();
    } else {
      element = createElement();
    }

    if (!element) {
      return;
    }

    element.classList.add('lumeer-public');

    document.currentScript.parentElement.appendChild(element);

    const mediaQueryList = window.matchMedia('(max-width: 700px)');
    checkVisibleElements(mediaQueryList, document.currentScript);
    mediaQueryList.addEventListener('change', checkVisibleElements);
  }

  function checkVisibleElements(mediaQueryList, currentDocument) {
    const elements = (document || currentDocument).querySelectorAll('.lumeer-public .icon-text');
    elements.forEach(node => {
      node.style.display = mediaQueryList.matches ? 'none' : 'block';
    });
  }

  // returns null when the organization, project or view is not valid, the script then renders nothing
  function validateParams(organization, project, view, topPanel, language) {
    if (!idPattern.test(organization || '') || !idPattern.test(project || '')) {
      return null;
    }
    if (view && !viewPattern.test(view)) {
      return null;
    }

    return {
      organization,
      project,
      view: view || null,
      topPanel: topPanelValues.includes(topPanel) ? topPanel : null,
      // a missing language is not forwarded, an unknown one falls back to English
      language: language ? (knownLanguages.includes(language) ? language : 'en') : null,
    };
  }

  function createUrl(base, params) {
    const url = new URL(base);
    Object.keys(params).forEach(name => {
      if (params[name]) {
        url.searchParams.set(name, params[name]);
      }
    });
    return url.toString();
  }

  function createFullScreenElement() {
    const searchParams = new URL(window.location.href).searchParams;
    const params = validateParams(
      searchParams.get('_o'),
      searchParams.get('_p'),
      searchParams.get('v'),
      searchParams.get('tp'),
      searchParams.get('l')
    );
    if (!params) {
      return null;
    }

    const urls = getElementUrls(params.language, params.organization, params.project);
    urls.publicView = createUrl(urls.publicView, {
      o: params.organization,
      p: params.project,
      tp: params.topPanel || 'true',
      v: params.view,
      l: params.language,
    });

    const div = document.createElement('div');
    div.style =
      'width:100%; height: 100%; color: #2b3e52; display: grid; height: 100%; grid-template-rows: 1fr auto; background: white;  border-radius: 3px;';
    div.appendChild(createElementContent(urls));

    return div;
  }

  function getElementUrls(language, organization, project) {
    let useInLumeer;
    let publicView;
    let copyText;
    let viewLargerText;

    const path = `open/${encodeURIComponent(organization)}/${encodeURIComponent(project)}`;
    if (language === 'cs') {
      useInLumeer = `https://get.lumeer.io/cs/${path}`;
      publicView = `https://d2b894al51csxx.cloudfront.net/cs/index.html`;
      copyText = createSvgUrl(copyTextSvgCs());
      viewLargerText = createSvgUrl(viewLargerSvgCs());
    } else {
      if (language === 'hu') {
        useInLumeer = `https://get.lumeer.io/hu/${path}`;
      } else {
        useInLumeer = `https://get.lumeer.io/en/${path}`;
      }
      publicView = `https://d2b894al51csxx.cloudfront.net/en/index.html`;
      copyText = createSvgUrl(copyTextSvgEn());
      viewLargerText = createSvgUrl(viewLargerSvgEn());
    }

    const poweredByImage = createSvgUrl(poweredBySvg());
    const copyIcon = createSvgUrl(copyIconSvg());
    const viewLargerIcon = createSvgUrl(expandIconSvg());

    return {useInLumeer, publicView, copyText, viewLargerText, poweredByImage, copyIcon, viewLargerIcon};
  }

  function createElement() {
    const params = validateParams(
      document.currentScript.getAttribute('data-o'),
      document.currentScript.getAttribute('data-p'),
      document.currentScript.getAttribute('data-v'),
      document.currentScript.getAttribute('data-tp'),
      document.currentScript.getAttribute('data-l')
    );
    if (!params) {
      return null;
    }

    const urls = getElementUrls(params.language, params.organization, params.project);
    urls.publicView = createUrl(urls.publicView, {
      o: params.organization,
      p: params.project,
      tp: params.topPanel,
      v: params.view,
    });
    urls.viewLarger = createUrl('https://www.lumeer.io/app-demo', {
      _o: params.organization,
      _p: params.project,
      tp: params.topPanel,
      v: params.view,
      l: params.language,
    });

    const div = document.createElement('div');
    div.style =
      'color: #2b3e52; display: grid; height: 100%; grid-template-rows: 1fr auto; border: solid 1px #e9ecef; border-radius: 3px; background: white;';
    div.appendChild(createElementContent(urls));

    return div;
  }

  // The markup is constant. Every dynamic value is set afterwards as an attribute, never as a part of the markup.
  function createElementContent(urls) {
    const template = document.createElement('template');
    template.innerHTML = `
    <iframe data-lumeer-src="publicView" width="100%" height="100%" style="min-height: 50px; box-sizing: border-box; border: 0;">
    </iframe>
    <div style="display: flex; flex-direction: row; flex-wrap: wrap; align-items: center; padding-left: 2rem; padding-right: 2rem; margin-top: 0.5rem; border-top: 1px solid rgb(233, 236, 239);">
      <a href="https://www.lumeer.io/" style="transition: all .2s ease-in-out;" target="_blank" rel="noopener noreferrer" onmouseover="this.style.transform='scale(1.1)'" onmouseout="this.style.transform=''">
         <img style="cursor: pointer; height: 20px; margin: 0.25rem; vertical-align: middle" data-lumeer-src="poweredByImage"/>
      </a>
      <div style="margin: 0.25rem; margin-left: auto">
        <a data-lumeer-href="useInLumeer" style="text-decoration: none; display: flex; align-items: center; transition: all .2s ease-in-out;" target="_blank" rel="noopener noreferrer" onmouseover="this.style.transform='scale(1.1)'" onmouseout="this.style.transform=''">
            <img style="height: 15px; margin-right: 0.4rem;" data-lumeer-src="copyIcon" />
            <img class="icon-text" style="height: 13.2px;" data-lumeer-src="copyText" />
        </a>
      </div>

        <div data-lumeer-larger style="margin: 0.25rem; margin-left: 2rem;">
        <a data-lumeer-href="viewLarger" target="_blank" rel="noopener noreferrer" style="text-decoration: none; display: flex; align-items: center; transition: all .2s ease-in-out;" onmouseover="this.style.transform='scale(1.1)'" onmouseout="this.style.transform=''">
        <img style="height: 15px; margin-right: 0.5rem;" data-lumeer-src="viewLargerIcon" />
        <img class="icon-text" style="height: 13.2px; margin-right: 0.5rem" data-lumeer-src="viewLargerText" />
        </a>
        </div>

    </div>`;

    const content = document.importNode(template.content, true);

    if (!urls.viewLarger) {
      content.querySelector('[data-lumeer-larger]').remove();
    }
    content.querySelectorAll('[data-lumeer-src]').forEach(node => {
      node.setAttribute('src', urls[node.getAttribute('data-lumeer-src')]);
      node.removeAttribute('data-lumeer-src');
    });
    content.querySelectorAll('[data-lumeer-href]').forEach(node => {
      node.setAttribute('href', urls[node.getAttribute('data-lumeer-href')]);
      node.removeAttribute('data-lumeer-href');
    });

    return content;
  }

  function createSvgUrl(svg) {
    return URL.createObjectURL(
      new Blob([svg], {
        type: 'image/svg+xml',
      })
    );
  }

  function poweredBySvg() {
    return `<svg xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:cc="http://creativecommons.org/ns#" xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:svg="http://www.w3.org/2000/svg" xmlns="http://www.w3.org/2000/svg" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" sodipodi:docname="powered_by_en.svg" inkscape:version="1.0 (4035a4f, 2020-05-01)" id="svg8" version="1.1" viewBox="0 0 165 23" height="46" width="328">
      <defs id="defs2">
          <rect id="rect106" height="80.469658" width="75.548935" y="211.95805" x="192.58051" />
      </defs>
      <sodipodi:namedview inkscape:window-maximized="0" inkscape:window-y="23" inkscape:window-x="0" inkscape:window-height="915" inkscape:window-width="1252" inkscape:snap-text-baseline="false" showgrid="false" inkscape:document-rotation="0" inkscape:current-layer="layer1" inkscape:document-units="mm" inkscape:cy="496.57053" inkscape:cx="388.24702" inkscape:zoom="0.58781078" inkscape:pageshadow="2" inkscape:pageopacity="0.0" borderopacity="1.0" bordercolor="#666666" pagecolor="#ffffff" id="base" />
      <metadata id="metadata5">
          <rdf:RDF>
              <cc:Work rdf:about="">
                  <dc:format>image/svg+xml</dc:format>
                  <dc:type rdf:resource="http://purl.org/dc/dcmitype/StillImage" />
                  <dc:title></dc:title>
              </cc:Work>
          </rdf:RDF>
      </metadata>
      <g id="layer1" inkscape:groupmode="layer" inkscape:label="Layer 1">
          <g transform="translate(-20.255243,-130.9839)" style="font-size:12.7px;line-height:1.05;font-family:Lato;-inkscape-font-specification:Lato;fill:#243645;fill-opacity:1;stroke-width:0.264583" id="text12" aria-label="Powered by">
              <g id="g997">
                  <path d="m 25.014772,142.27325 q 0.52705,0 0.9271,-0.1397 0.4064,-0.1397 0.67945,-0.38735 0.2794,-0.254 0.4191,-0.60325 0.1397,-0.34925 0.1397,-0.76835 0,-0.86995 -0.53975,-1.3589 -0.5334,-0.48895 -1.6256,-0.48895 h -1.4605 v 3.7465 z m 0,-4.71805 q 0.8636,0 1.4986,0.2032 0.64135,0.19685 1.06045,0.56515 0.4191,0.3683 0.6223,0.889 0.20955,0.5207 0.20955,1.16205 0,0.635 -0.22225,1.16205 -0.22225,0.52705 -0.65405,0.90805 -0.42545,0.381 -1.06045,0.5969 -0.62865,0.20955 -1.45415,0.20955 h -1.4605 v 3.4036 h -1.22555 v -9.09955 z" style="font-size:12.7px;fill:#243645;fill-opacity:1;stroke-width:0.264583" id="path969" />
                  <path d="m 32.041245,140.1206 q 0.70485,0 1.27,0.23495 0.56515,0.23495 0.9652,0.66675 0.40005,0.4318 0.6096,1.04775 0.2159,0.6096 0.2159,1.36525 0,0.762 -0.2159,1.3716 -0.20955,0.6096 -0.6096,1.0414 -0.40005,0.4318 -0.9652,0.66675 -0.56515,0.2286 -1.27,0.2286 -0.7112,0 -1.2827,-0.2286 -0.56515,-0.23495 -0.9652,-0.66675 -0.40005,-0.4318 -0.61595,-1.0414 -0.20955,-0.6096 -0.20955,-1.3716 0,-0.75565 0.20955,-1.36525 0.2159,-0.61595 0.61595,-1.04775 0.40005,-0.4318 0.9652,-0.66675 0.5715,-0.23495 1.2827,-0.23495 z m 0,5.7404 q 0.9525,0 1.4224,-0.635 0.4699,-0.64135 0.4699,-1.78435 0,-1.14935 -0.4699,-1.7907 -0.4699,-0.64135 -1.4224,-0.64135 -0.4826,0 -0.84455,0.1651 -0.3556,0.1651 -0.5969,0.47625 -0.23495,0.31115 -0.3556,0.76835 -0.1143,0.45085 -0.1143,1.02235 0,1.143 0.4699,1.78435 0.47625,0.635 1.44145,0.635 z" style="font-size:12.7px;fill:#243645;fill-opacity:1;stroke-width:0.264583" id="path971" />
                  <path d="m 45.294885,140.2222 -2.0828,6.43255 h -0.89535 q -0.1651,0 -0.2286,-0.2159 l -1.4224,-4.36245 q -0.0508,-0.14605 -0.08255,-0.2921 -0.03175,-0.1524 -0.0635,-0.29845 -0.03175,0.14605 -0.0635,0.29845 -0.03175,0.14605 -0.08255,0.29845 l -1.4478,4.3561 q -0.05715,0.2159 -0.254,0.2159 h -0.8509 l -2.0828,-6.43255 h 0.889 q 0.13335,0 0.22225,0.0699 0.09525,0.0699 0.127,0.1651 l 1.2319,4.1402 q 0.10795,0.4572 0.17145,0.8636 0.05715,-0.20955 0.1143,-0.42545 0.0635,-0.2159 0.13335,-0.43815 l 1.3589,-4.1656 q 0.03175,-0.0952 0.10795,-0.15875 0.08255,-0.0635 0.19685,-0.0635 h 0.4953 q 0.127,0 0.20955,0.0635 0.08255,0.0635 0.1143,0.15875 l 1.32715,4.1656 q 0.06985,0.22225 0.127,0.43815 0.05715,0.2159 0.10795,0.42545 0.03175,-0.20955 0.0762,-0.4191 0.0508,-0.2159 0.10795,-0.4445 l 1.2573,-4.1402 q 0.03175,-0.1016 0.12065,-0.1651 0.0889,-0.0699 0.20955,-0.0699 z" style="font-size:12.7px;fill:#243645;fill-opacity:1;stroke-width:0.264583" id="path973" />
                  <path d="m 50.601502,142.7368 q 0,-0.3937 -0.1143,-0.71755 -0.10795,-0.3302 -0.32385,-0.56515 -0.20955,-0.2413 -0.51435,-0.3683 -0.3048,-0.13335 -0.69215,-0.13335 -0.8128,0 -1.28905,0.47625 -0.4699,0.4699 -0.5842,1.3081 z m 0.9144,3.01625 q -0.20955,0.254 -0.50165,0.4445 -0.2921,0.18415 -0.62865,0.3048 -0.3302,0.12065 -0.6858,0.1778 -0.3556,0.0635 -0.70485,0.0635 -0.66675,0 -1.2319,-0.22225 -0.5588,-0.2286 -0.97155,-0.6604 -0.4064,-0.43815 -0.635,-1.0795 -0.2286,-0.64135 -0.2286,-1.4732 0,-0.6731 0.2032,-1.2573 0.20955,-0.5842 0.5969,-1.00965 0.38735,-0.4318 0.94615,-0.6731 0.5588,-0.24765 1.2573,-0.24765 0.57785,0 1.0668,0.19685 0.4953,0.1905 0.8509,0.5588 0.36195,0.36195 0.56515,0.9017 0.2032,0.5334 0.2032,1.2192 0,0.2667 -0.05715,0.3556 -0.05715,0.0889 -0.2159,0.0889 h -4.29895 q 0.01905,0.6096 0.1651,1.06045 0.1524,0.45085 0.4191,0.75565 0.2667,0.29845 0.635,0.45085 0.3683,0.14605 0.8255,0.14605 0.42545,0 0.73025,-0.0952 0.31115,-0.1016 0.5334,-0.2159 0.22225,-0.1143 0.3683,-0.20955 0.1524,-0.1016 0.26035,-0.1016 0.1397,0 0.2159,0.10795 z" style="font-size:12.7px;fill:#243645;fill-opacity:1;stroke-width:0.264583" id="path975" />
                  <path d="m 54.066618,141.51125 q 0.3048,-0.6604 0.7493,-1.0287 0.4445,-0.37465 1.08585,-0.37465 0.2032,0 0.38735,0.0445 0.1905,0.0444 0.33655,0.1397 l -0.08255,0.84455 q -0.0381,0.15875 -0.1905,0.15875 -0.0889,0 -0.26035,-0.0381 -0.17145,-0.0381 -0.38735,-0.0381 -0.3048,0 -0.5461,0.0889 -0.23495,0.0889 -0.42545,0.2667 -0.18415,0.17145 -0.33655,0.4318 -0.14605,0.254 -0.2667,0.5842 v 4.064 h -1.13665 v -6.43255 h 0.6477 q 0.18415,0 0.254,0.0699 0.06985,0.0699 0.09525,0.2413 z" style="font-size:12.7px;fill:#243645;fill-opacity:1;stroke-width:0.264583" id="path977" />
                  <path d="m 61.664391,142.7368 q 0,-0.3937 -0.1143,-0.71755 -0.10795,-0.3302 -0.32385,-0.56515 -0.20955,-0.2413 -0.51435,-0.3683 -0.3048,-0.13335 -0.69215,-0.13335 -0.8128,0 -1.28905,0.47625 -0.4699,0.4699 -0.5842,1.3081 z m 0.9144,3.01625 q -0.20955,0.254 -0.50165,0.4445 -0.2921,0.18415 -0.62865,0.3048 -0.3302,0.12065 -0.6858,0.1778 -0.3556,0.0635 -0.70485,0.0635 -0.66675,0 -1.2319,-0.22225 -0.5588,-0.2286 -0.97155,-0.6604 -0.4064,-0.43815 -0.635,-1.0795 -0.2286,-0.64135 -0.2286,-1.4732 0,-0.6731 0.2032,-1.2573 0.20955,-0.5842 0.5969,-1.00965 0.38735,-0.4318 0.94615,-0.6731 0.5588,-0.24765 1.2573,-0.24765 0.57785,0 1.0668,0.19685 0.4953,0.1905 0.8509,0.5588 0.36195,0.36195 0.56515,0.9017 0.2032,0.5334 0.2032,1.2192 0,0.2667 -0.05715,0.3556 -0.05715,0.0889 -0.2159,0.0889 h -4.29895 q 0.01905,0.6096 0.1651,1.06045 0.1524,0.45085 0.4191,0.75565 0.2667,0.29845 0.635,0.45085 0.3683,0.14605 0.8255,0.14605 0.42545,0 0.73025,-0.0952 0.31115,-0.1016 0.5334,-0.2159 0.22225,-0.1143 0.3683,-0.20955 0.1524,-0.1016 0.26035,-0.1016 0.1397,0 0.2159,0.10795 z" style="font-size:12.7px;fill:#243645;fill-opacity:1;stroke-width:0.264583" id="path979" />
                  <path d="m 68.247357,141.75255 q -0.3175,-0.42545 -0.6858,-0.59055 -0.3683,-0.17145 -0.8255,-0.17145 -0.89535,0 -1.37795,0.64135 -0.4826,0.64135 -0.4826,1.8288 0,0.62865 0.10795,1.0795 0.10795,0.4445 0.3175,0.7366 0.20955,0.28575 0.51435,0.4191 0.3048,0.13335 0.69215,0.13335 0.5588,0 0.97155,-0.254 0.4191,-0.254 0.76835,-0.71755 z m 1.1303,-4.45135 v 9.35355 h -0.6731 q -0.2413,0 -0.3048,-0.23495 l -0.1016,-0.78105 q -0.41275,0.4953 -0.9398,0.8001 -0.52705,0.3048 -1.2192,0.3048 -0.55245,0 -1.0033,-0.20955 -0.45085,-0.2159 -0.76835,-0.62865 -0.3175,-0.41275 -0.48895,-1.0287 -0.17145,-0.61595 -0.17145,-1.41605 0,-0.7112 0.1905,-1.3208 0.1905,-0.61595 0.5461,-1.0668 0.3556,-0.45085 0.86995,-0.70485 0.5207,-0.26035 1.1684,-0.26035 0.59055,0 1.00965,0.2032 0.42545,0.19685 0.75565,0.55245 v -3.56235 z" style="font-size:12.7px;fill:#243645;fill-opacity:1;stroke-width:0.264583" id="path981" />
                  <path d="m 75.561366,145.10535 q 0.31115,0.4191 0.679449,0.59055 0.37465,0.17145 0.81915,0.17145 0.90805,0 1.39065,-0.64135 0.4826,-0.64135 0.4826,-1.91135 0,-1.1811 -0.4318,-1.73355 -0.42545,-0.5588 -1.2192,-0.5588 -0.55245,0 -0.9652,0.254 -0.406399,0.254 -0.755649,0.71755 z m 0,-3.95605 q 0.4064,-0.4699 0.914399,-0.7493 0.51435,-0.2794 1.1811,-0.2794 0.56515,0 1.016,0.2159 0.4572,0.2159 0.7747,0.62865 0.3175,0.4064 0.4826,0.9906 0.17145,0.5842 0.17145,1.31445 0,0.78105 -0.1905,1.4224 -0.1905,0.64135 -0.55245,1.09855 -0.3556,0.45085 -0.86995,0.70485 -0.51435,0.24765 -1.1557,0.24765 -0.635,0 -1.07315,-0.23495 -0.431799,-0.2413 -0.755649,-0.67945 l -0.05715,0.5842 q -0.0508,0.2413 -0.2921,0.2413 h -0.73025 v -9.35355 h 1.13665 z" style="font-size:12.7px;fill:#243645;fill-opacity:1;stroke-width:0.264583" id="path983" />
                  <path d="m 86.919928,140.2222 -3.58775,8.3312 q -0.05715,0.127 -0.14605,0.2032 -0.08255,0.0762 -0.26035,0.0762 h -0.8382 l 1.17475,-2.5527 -2.6543,-6.0579 h 0.9779 q 0.14605,0 0.2286,0.0762 0.0889,0.0699 0.12065,0.15875 l 1.72085,4.0513 q 0.1016,0.2667 0.17145,0.5588 0.0889,-0.29845 0.1905,-0.56515 l 1.67005,-4.04495 q 0.0381,-0.1016 0.127,-0.1651 0.09525,-0.0699 0.20955,-0.0699 z" style="font-size:12.7px;fill:#243645;fill-opacity:1;stroke-width:0.264583" id="path985" />
              </g>
          </g>
          <g transform="matrix(0.26458333,0,0,0.26458333,74.0952,1.4650684)" id="g102">
              <path class="st1" d="m 124.66403,53.7 v 7.2 h -25.3 V 18.2 h 8.8 v 35.5 z" id="path5" inkscape:connector-curvature="0" style="fill:#243645" />
              <path class="st1" d="m 146.46403,53.8 c 1.4,0 2.7,-0.2 3.8,-0.7 1.1,-0.5 2.1,-1.2 2.9,-2 0.8,-0.9 1.4,-1.9 1.8,-3.2 0.4,-1.3 0.6,-2.7 0.6,-4.2 V 18.2 h 8.8 v 25.4 c 0,2.6 -0.4,5 -1.2,7.1 -0.8,2.2 -2,4 -3.6,5.6 -1.5,1.6 -3.4,2.8 -5.6,3.7 -2.2,0.9 -4.7,1.3 -7.5,1.3 -2.8,0 -5.3,-0.4 -7.5,-1.3 -2.2,-0.9 -4.1,-2.1 -5.7,-3.7 -1.5,-1.6 -2.7,-3.4 -3.6,-5.6 -0.8,-2.2 -1.2,-4.5 -1.2,-7.1 V 18.2 h 8.8 v 25.4 c 0,1.6 0.2,3 0.6,4.2 0.4,1.3 1,2.3 1.8,3.2 0.8,0.9 1.7,1.6 2.9,2 1.1,0.6 2.4,0.8 3.9,0.8 z" id="path7" inkscape:connector-curvature="0" style="fill:#243645" />
              <path class="st1" d="m 219.86403,18.2 v 42.6 h -7.8 V 34.7 c 0,-0.5 0,-1.1 0,-1.8 0,-0.6 0.1,-1.3 0.2,-1.9 l -12.2,23.1 c -0.7,1.3 -1.7,1.9 -3.1,1.9 h -1.2 c -0.7,0 -1.3,-0.2 -1.8,-0.5 -0.5,-0.3 -1,-0.8 -1.3,-1.4 l -12.3,-23.2 c 0.1,0.7 0.1,1.3 0.1,2 0,0.6 0.1,1.2 0.1,1.8 v 26.2 h -7.8 V 18.2 h 6.7 c 0.4,0 0.7,0 1,0 0.3,0 0.6,0.1 0.8,0.2 0.2,0.1 0.4,0.2 0.6,0.4 0.2,0.2 0.4,0.4 0.5,0.8 l 11.9,22.7 c 0.4,0.7 0.7,1.4 1,2.1 0.3,0.7 0.6,1.5 0.9,2.2 0.3,-0.8 0.6,-1.5 0.9,-2.3 0.3,-0.7 0.7,-1.5 1,-2.1 l 11.8,-22.7 c 0.2,-0.3 0.4,-0.6 0.6,-0.8 0.2,-0.2 0.4,-0.3 0.6,-0.4 0.2,-0.1 0.5,-0.1 0.8,-0.2 0.3,0 0.6,0 1,0 h 7 z" id="path9" inkscape:connector-curvature="0" style="fill:#243645" />
              <path class="st1" d="m 237.56403,25.1 v 11 h 14.2 v 6.7 h -14.2 V 54 h 18.3 v 6.9 h -27.2 V 18.2 h 27.2 v 6.9 z" id="path11" inkscape:connector-curvature="0" style="fill:#243645" />
              <path class="st1" d="m 271.36403,25.1 v 11 h 14.2 v 6.7 h -14.2 V 54 h 18.3 v 6.9 h -27.2 V 18.2 h 27.2 v 6.9 z" id="path13" inkscape:connector-curvature="0" style="fill:#243645" />
              <path class="st1" d="m 330.16403,60.8 h -8 c -1.5,0 -2.6,-0.6 -3.2,-1.7 l -8.1,-13.1 c -0.3,-0.5 -0.7,-0.9 -1.1,-1.1 -0.4,-0.2 -1,-0.4 -1.8,-0.4 h -3 v 16.2 h -8.8 V 18.2 h 13.4 c 3,0 5.5,0.3 7.6,0.9 2.1,0.6 3.8,1.5 5.2,2.6 1.4,1.1 2.3,2.4 3,3.9 0.6,1.5 0.9,3.2 0.9,5 0,1.4 -0.2,2.7 -0.6,4 -0.4,1.3 -1,2.4 -1.7,3.5 -0.8,1 -1.7,2 -2.8,2.8 -1.1,0.8 -2.4,1.4 -3.8,1.9 0.6,0.3 1.1,0.7 1.6,1.1 0.5,0.4 0.9,1 1.3,1.6 z m -20.6,-22.4 c 1.4,0 2.7,-0.2 3.7,-0.5 1,-0.4 1.9,-0.9 2.6,-1.5 0.7,-0.6 1.2,-1.4 1.5,-2.2 0.3,-0.9 0.5,-1.8 0.5,-2.8 0,-2 -0.7,-3.6 -2,-4.7 -1.3,-1.1 -3.4,-1.7 -6.1,-1.7 h -4.6 v 13.5 h 4.4 z" id="path15" inkscape:connector-curvature="0" style="fill:#243645" />
              <path class="st1" d="m 35.96403,72.8 c -16.4,0 -29.7,-13.3 -29.7,-29.7 0,-3.2 0.5,-6.3 1.5,-9.2 1.6,-2.1 4.3,-4.1 8.6,-5.6 6.1,3.8 12.2,5.6 18.1,5.6 3.8,0 7.6,-0.7 11.3,-2.2 2.3,-1.7 4.8,-2.4 7.1,-2.4 5.1,0 9.8,3.6 12.3,8.5 0.3,1.8 0.5,3.6 0.5,5.4 0,16.3 -13.3,29.6 -29.7,29.6 m -3.9,-72.8 c -9.3,0.5 -16.6,3.4 -17.4,11.4 -8.6,2.1 -15.39999995,7.3 -14.59999995,23.1 0.8,-0.8 1.29999995,-1.8 2.59999995,-1.8 -0.4,3 -0.1,5.8 0.6,7.9 -0.1,0.8 -0.1,1.7 -0.1,2.6 0,18.1 14.7,32.8 32.8,32.8 18.1,0 32.8,-14.7 32.8,-32.8 0,0 0,-0.1 0,-0.1 1.2,-2.2 1.9,-5.1 1.1,-8 1,1 1.8,2.6 2.1,4.4 -1,-21.3 -10.1,-31.9 -24.9,-34.3 0.9,-1.1 2.5,-1.7 4.7,-1.7 1,0 2,0.1 3.1,0.4 -5.2,-2.4 -9.7,-3.5 -13.6,-3.5 -4,0 -7.4,1.1 -10.3,3 -1,-1.4 -0.5,-2.7 1.1,-3.4" id="path17" inkscape:connector-curvature="0" style="fill:#243645" />
              <path class="st1" d="m 28.56403,41 c -1.7,0 -3.2,1.4 -3.2,3.2 0,1.7 1.4,3.2 3.2,3.2 1.7,0 3.2,-1.4 3.2,-3.2 0,-0.3 0,-0.5 -0.1,-0.8 h -2.3 l 0.4,-2.2 c -0.4,-0.1 -0.8,-0.2 -1.2,-0.2" id="path19" inkscape:connector-curvature="0" style="fill:#243645" />
              <path class="st1" d="m 43.46403,41 c -1.7,0 -3.2,1.4 -3.2,3.2 0,1.7 1.4,3.2 3.2,3.2 1.7,0 3.2,-1.4 3.2,-3.2 0,-0.2 0,-0.5 -0.1,-0.7 h -2.2 l 0.4,-2.2 c -0.4,-0.2 -0.8,-0.3 -1.3,-0.3" id="path21" inkscape:connector-curvature="0" style="fill:#243645" />
              <path class="st1" d="m 41.26403,54 c -0.8,-0.3 -1.5,-0.5 -2.2,-0.5 -1.3,0 -2.3,0.6 -3.1,1.5 -0.8,-0.9 -1.8,-1.5 -3.1,-1.5 -0.7,0 -1.4,0.2 -2.2,0.5 -3.5,1.5 -4.4,4.8 -8.7,5.6 0,0 2.3,2.3 6.6,2.3 2,0 4.5,-0.5 7.4,-2 2.9,1.5 5.4,2 7.4,2 4.3,0 6.6,-2.3 6.6,-2.3 -4.3,-0.8 -5.2,-4.1 -8.7,-5.6 z" id="path23" inkscape:connector-curvature="0" style="fill:#243645" />
          </g>
          <text style="font-size:10.58329999999999949px;line-height:1.25;font-family:Lato;-inkscape-font-specification:Lato;white-space:pre;shape-inside:url(#rect106);" id="text104" xml:space="preserve" />
      </g>
      <style type="text/css" id="style3">
          .st1 {
              fill: #243645;
          }

      </style>
  </svg>`;
  }

  function copyIconSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" style="fill:#243645"><path d="M320 448v40c0 13.255-10.745 24-24 24H24c-13.255 0-24-10.745-24-24V120c0-13.255 10.745-24 24-24h72v296c0 30.879 25.121 56 56 56h168zm0-344V0H152c-13.255 0-24 10.745-24 24v368c0 13.255 10.745 24 24 24h272c13.255 0 24-10.745 24-24V128H344c-13.2 0-24-10.8-24-24zm120.971-31.029L375.029 7.029A24 24 0 0 0 358.059 0H352v96h96v-6.059a24 24 0 0 0-7.029-16.97z"/></svg>`;
  }

  function expandIconSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" style="fill:#243645"><path d="M212.686 315.314L120 408l32.922 31.029c15.12 15.12 4.412 40.971-16.97 40.971h-112C10.697 480 0 469.255 0 456V344c0-21.382 25.803-32.09 40.922-16.971L72 360l92.686-92.686c6.248-6.248 16.379-6.248 22.627 0l25.373 25.373c6.249 6.248 6.249 16.378 0 22.627zm22.628-118.628L328 104l-32.922-31.029C279.958 57.851 290.666 32 312.048 32h112C437.303 32 448 42.745 448 56v112c0 21.382-25.803 32.09-40.922 16.971L376 152l-92.686 92.686c-6.248 6.248-16.379 6.248-22.627 0l-25.373-25.373c-6.249-6.248-6.249-16.378 0-22.627z"/></svg>`;
  }

  function copyTextSvgEn() {
    return `<svg
   xmlns:dc="http://purl.org/dc/elements/1.1/"
   xmlns:cc="http://creativecommons.org/ns#"
   xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
   xmlns:svg="http://www.w3.org/2000/svg"
   xmlns="http://www.w3.org/2000/svg"
   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
   width="23.661158mm"
   height="3.8692665mm"
   viewBox="0 0 23.661158 3.8692665"
   version="1.1"
   id="svg8"
   inkscape:version="0.92.2 5c3e80d, 2017-08-06"
   sodipodi:docname="copy-project.svg">
  <defs
     id="defs2" />
  <sodipodi:namedview
     id="base"
     pagecolor="#ffffff"
     bordercolor="#666666"
     borderopacity="1.0"
     inkscape:pageopacity="0.0"
     inkscape:pageshadow="2"
     inkscape:zoom="5.6"
     inkscape:cx="13.680002"
     inkscape:cy="0.64593196"
     inkscape:document-units="mm"
     inkscape:current-layer="layer1"
     showgrid="false"
     fit-margin-top="0"
     fit-margin-left="0"
     fit-margin-right="0"
     fit-margin-bottom="0"
     inkscape:window-width="1634"
     inkscape:window-height="1005"
     inkscape:window-x="46"
     inkscape:window-y="1"
     inkscape:window-maximized="1" />
  <metadata
     id="metadata5">
    <rdf:RDF>
      <cc:Work
         rdf:about="">
        <dc:format>image/svg+xml</dc:format>
        <dc:type
           rdf:resource="http://purl.org/dc/dcmitype/StillImage" />
        <dc:title></dc:title>
      </cc:Work>
    </rdf:RDF>
  </metadata>
  <g
     inkscape:label="Layer 1"
     inkscape:groupmode="layer"
     id="layer1"
     transform="translate(-28.160738,-89.791936)">
    <g
       aria-label="Copy Project"
       style="font-style:normal;font-variant:normal;font-weight:500;font-stretch:normal;font-size:4.23333311px;line-height:1.5;font-family:Lato;-inkscape-font-specification:'Lato Medium';letter-spacing:0px;word-spacing:0px;fill:#253746;fill-opacity:1;stroke:none;stroke-width:0.26458332"
       id="text817">
      <path
         d="m 30.467904,92.240919 q 0.0381,0 0.06562,0.02963 l 0.1778,0.194733 q -0.186267,0.220133 -0.455083,0.340783 -0.2667,0.12065 -0.643467,0.12065 -0.3302,0 -0.599017,-0.1143 -0.2667,-0.1143 -0.4572,-0.319616 -0.188383,-0.205317 -0.2921,-0.491067 -0.103716,-0.28575 -0.103716,-0.62865 0,-0.3429 0.10795,-0.62865 0.110066,-0.28575 0.306916,-0.491066 0.19685,-0.205317 0.4699,-0.319617 0.275167,-0.1143 0.607484,-0.1143 0.32385,0 0.575733,0.105833 0.251883,0.105834 0.43815,0.281517 l -0.148167,0.20955 q -0.01482,0.02328 -0.0381,0.0381 -0.02117,0.01482 -0.05715,0.01482 -0.04022,0 -0.09525,-0.04022 -0.05292,-0.04022 -0.141816,-0.0889 -0.08678,-0.0508 -0.2159,-0.09102 -0.129117,-0.04022 -0.321734,-0.04022 -0.226483,0 -0.414866,0.08043 -0.188384,0.07832 -0.325967,0.2286 -0.135467,0.148167 -0.211667,0.366183 -0.07408,0.2159 -0.07408,0.48895 0,0.277284 0.07832,0.493184 0.07832,0.215899 0.2159,0.366183 0.137583,0.150283 0.32385,0.2286 0.186266,0.07832 0.402166,0.07832 0.131234,0 0.23495,-0.01482 0.105834,-0.01693 0.192617,-0.04868 0.0889,-0.03175 0.167217,-0.08043 0.07832,-0.0508 0.154516,-0.12065 0.01693,-0.01482 0.03598,-0.02328 0.01905,-0.01058 0.04022,-0.01058 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path838" />
      <path
         d="m 31.954862,90.708453 q 0.237067,0 0.427567,0.07832 0.192617,0.0762 0.325967,0.22225 0.135466,0.143933 0.207433,0.34925 0.07197,0.2032 0.07197,0.4572 0,0.253999 -0.07197,0.459316 -0.07197,0.205317 -0.207433,0.34925 -0.13335,0.143933 -0.325967,0.22225 -0.1905,0.0762 -0.427567,0.0762 -0.239183,0 -0.431799,-0.0762 -0.1905,-0.07832 -0.325967,-0.22225 -0.135467,-0.143933 -0.20955,-0.34925 -0.07197,-0.205317 -0.07197,-0.459316 0,-0.254 0.07197,-0.4572 0.07408,-0.205317 0.20955,-0.34925 0.135467,-0.14605 0.325967,-0.22225 0.192616,-0.07832 0.431799,-0.07832 z m 0,1.8923 q 0.3048,0 0.455084,-0.205317 0.150283,-0.205317 0.150283,-0.57785 0,-0.372533 -0.150283,-0.57785 -0.150284,-0.207433 -0.455084,-0.207433 -0.309033,0 -0.461433,0.207433 -0.150283,0.205317 -0.150283,0.57785 0,0.372533 0.150283,0.57785 0.1524,0.205317 0.461433,0.205317 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path840" />
      <path
         d="m 33.85715,92.363686 q 0.1016,0.13335 0.218017,0.186267 0.118533,0.05292 0.264583,0.05292 0.283634,0 0.43815,-0.2032 0.156634,-0.205316 0.156634,-0.596899 0,-0.205317 -0.03598,-0.34925 -0.03387,-0.14605 -0.1016,-0.237067 -0.06562,-0.09313 -0.162983,-0.135467 -0.09737,-0.04445 -0.220133,-0.04445 -0.179917,0 -0.313267,0.08043 -0.131233,0.08043 -0.243417,0.2286 z m -0.02117,-1.299633 q 0.06773,-0.08043 0.143933,-0.14605 0.07832,-0.06773 0.167217,-0.1143 0.0889,-0.04868 0.188383,-0.07408 0.1016,-0.02752 0.2159,-0.02752 0.18415,0 0.332317,0.07197 0.150283,0.07197 0.256116,0.211666 0.105834,0.1397 0.162984,0.345017 0.05927,0.205317 0.05927,0.472017 0,0.239183 -0.06562,0.444499 -0.0635,0.2032 -0.18415,0.353484 -0.118534,0.150283 -0.2921,0.237066 -0.17145,0.08467 -0.38735,0.08467 -0.192617,0 -0.3302,-0.0635 -0.137584,-0.0635 -0.245534,-0.1778 v 0.93345 H 33.4444 V 90.74232 h 0.24765 q 0.08678,0 0.10795,0.08255 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path842" />
      <path
         d="m 37.647373,90.74232 -1.1938,2.774949 q -0.01905,0.04657 -0.0508,0.07197 -0.03175,0.0254 -0.09313,0.0254 h -0.306916 l 0.3937,-0.85725 -0.88265,-2.015066 h 0.359833 q 0.05292,0 0.08255,0.0254 0.02963,0.0254 0.04233,0.05715 l 0.5461,1.291166 q 0.01693,0.04868 0.03175,0.09948 0.01693,0.04868 0.02752,0.09737 0.01482,-0.0508 0.03175,-0.09948 0.01693,-0.0508 0.03598,-0.09948 l 0.52705,-1.289049 q 0.01482,-0.03598 0.04657,-0.05927 0.03175,-0.02328 0.07197,-0.02328 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path844" />
      <path
         d="m 39.923385,91.417536 q 0.17145,0 0.300567,-0.04445 0.131233,-0.04445 0.218016,-0.124883 0.0889,-0.08255 0.13335,-0.194733 0.04445,-0.1143 0.04445,-0.251884 0,-0.277283 -0.173566,-0.436033 -0.17145,-0.15875 -0.522817,-0.15875 h -0.4699 v 1.210733 z m 0,-1.564216 q 0.2921,0 0.508,0.06773 0.2159,0.06773 0.357717,0.192617 0.141816,0.122766 0.20955,0.29845 0.06985,0.175683 0.06985,0.389466 0,0.213784 -0.07408,0.3937 -0.07408,0.1778 -0.218016,0.306917 -0.143934,0.129117 -0.359834,0.201083 -0.213783,0.06985 -0.493183,0.06985 h -0.4699 v 1.119717 h -0.45085 V 89.85332 Z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path846" />
      <path
         d="m 41.829245,91.15507 q 0.103716,-0.211667 0.249766,-0.332317 0.14605,-0.12065 0.351367,-0.12065 0.06985,0 0.131233,0.01693 0.0635,0.01482 0.110067,0.04657 l -0.02752,0.31115 q -0.01482,0.05715 -0.06985,0.05715 -0.02963,0 -0.0889,-0.01058 -0.05927,-0.0127 -0.127,-0.0127 -0.09948,0 -0.175683,0.02963 -0.0762,0.02752 -0.137583,0.08467 -0.05927,0.05503 -0.105834,0.137583 -0.04657,0.08043 -0.08678,0.18415 v 1.3462 h -0.41275 V 90.74232 h 0.237067 q 0.06773,0 0.09102,0.0254 0.0254,0.02328 0.03598,0.08467 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path848" />
      <path
         d="m 43.828039,90.708453 q 0.237067,0 0.427567,0.07832 0.192616,0.0762 0.325966,0.22225 0.135467,0.143933 0.207434,0.34925 0.07197,0.2032 0.07197,0.4572 0,0.253999 -0.07197,0.459316 -0.07197,0.205317 -0.207434,0.34925 -0.13335,0.143933 -0.325966,0.22225 -0.1905,0.0762 -0.427567,0.0762 -0.239183,0 -0.4318,-0.0762 -0.1905,-0.07832 -0.325967,-0.22225 -0.135466,-0.143933 -0.20955,-0.34925 -0.07197,-0.205317 -0.07197,-0.459316 0,-0.254 0.07197,-0.4572 0.07408,-0.205317 0.20955,-0.34925 0.135467,-0.14605 0.325967,-0.22225 0.192617,-0.07832 0.4318,-0.07832 z m 0,1.8923 q 0.3048,0 0.455083,-0.205317 0.150284,-0.205317 0.150284,-0.57785 0,-0.372533 -0.150284,-0.57785 -0.150283,-0.207433 -0.455083,-0.207433 -0.309033,0 -0.461433,0.207433 -0.150284,0.205317 -0.150284,0.57785 0,0.372533 0.150284,0.57785 0.1524,0.205317 0.461433,0.205317 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path850" />
      <path
         d="m 45.749377,90.74232 v 2.285999 q 0,0.13335 -0.03598,0.24765 -0.03387,0.116417 -0.110067,0.201084 -0.07408,0.08678 -0.194733,0.135466 -0.118534,0.04868 -0.287867,0.04868 -0.06985,0 -0.127,-0.01058 -0.05927,-0.01058 -0.118533,-0.02963 l 0.01693,-0.224367 q 0.0085,-0.04022 0.0381,-0.04445 0.02752,-0.0042 0.10795,-0.0042 0.162983,0 0.230717,-0.07408 0.06773,-0.07408 0.06773,-0.245534 V 90.74232 Z m 0.07832,-0.664634 q 0,0.05715 -0.02328,0.110067 -0.02328,0.0508 -0.0635,0.09102 -0.04022,0.0381 -0.09313,0.06138 -0.0508,0.02117 -0.110067,0.02117 -0.05715,0 -0.10795,-0.02117 -0.0508,-0.02328 -0.09102,-0.06138 -0.0381,-0.04022 -0.06138,-0.09102 -0.02117,-0.05292 -0.02117,-0.110067 0,-0.05927 0.02117,-0.110066 0.02328,-0.05292 0.06138,-0.09102 0.04022,-0.04022 0.09102,-0.06138 0.0508,-0.02328 0.10795,-0.02328 0.05927,0 0.110067,0.02328 0.05292,0.02117 0.09313,0.06138 0.04022,0.0381 0.0635,0.09102 0.02328,0.0508 0.02328,0.110066 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path852" />
      <path
         d="m 47.775623,91.578403 q 0,-0.122767 -0.03598,-0.226483 -0.03387,-0.103717 -0.1016,-0.179917 -0.06773,-0.0762 -0.1651,-0.118533 -0.09737,-0.04233 -0.224366,-0.04233 -0.26035,0 -0.410633,0.150284 -0.148167,0.150283 -0.188384,0.416983 z m 0.340783,1.007533 q -0.0762,0.0889 -0.175683,0.154517 -0.09948,0.0635 -0.211667,0.103716 -0.112183,0.04022 -0.232833,0.05927 -0.118534,0.01905 -0.23495,0.01905 -0.22225,0 -0.41275,-0.07408 -0.188383,-0.0762 -0.328083,-0.220134 -0.137584,-0.14605 -0.2159,-0.359833 -0.0762,-0.2159 -0.0762,-0.4953 0,-0.224366 0.06985,-0.416983 0.06985,-0.194733 0.198966,-0.338667 0.131234,-0.143933 0.319617,-0.226483 0.188383,-0.08255 0.423333,-0.08255 0.19685,0 0.36195,0.06562 0.167217,0.0635 0.287867,0.186266 0.12065,0.122767 0.188383,0.302684 0.06985,0.179916 0.06985,0.410633 0,0.09525 -0.02117,0.129117 -0.02117,0.03175 -0.07832,0.03175 h -1.4097 q 0.0063,0.192616 0.05503,0.336549 0.04868,0.141817 0.13335,0.237067 0.08678,0.09525 0.205317,0.141817 0.118533,0.04657 0.264583,0.04657 0.137583,0 0.237067,-0.03175 0.1016,-0.03175 0.173566,-0.06773 0.07408,-0.0381 0.122767,-0.06985 0.0508,-0.03175 0.0889,-0.03175 0.0508,0 0.07832,0.0381 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path854" />
      <path
         d="m 50.098861,91.144486 q -0.01905,0.02328 -0.0381,0.0381 -0.01693,0.0127 -0.0508,0.0127 -0.03387,0 -0.07197,-0.0254 -0.03598,-0.02752 -0.09313,-0.05715 -0.05503,-0.03175 -0.135467,-0.05715 -0.07832,-0.02752 -0.194733,-0.02752 -0.1524,0 -0.268816,0.05503 -0.116417,0.05503 -0.194734,0.156633 -0.0762,0.1016 -0.116416,0.24765 -0.04022,0.14605 -0.04022,0.328084 0,0.188383 0.04233,0.336549 0.04233,0.14605 0.12065,0.24765 0.07832,0.09948 0.1905,0.1524 0.112183,0.0508 0.249767,0.0508 0.13335,0 0.220133,-0.03175 0.08678,-0.03387 0.143933,-0.07197 0.05715,-0.0381 0.09525,-0.06985 0.0381,-0.03387 0.07832,-0.03387 0.0508,0 0.07832,0.0381 l 0.118533,0.1524 q -0.07408,0.09102 -0.167217,0.154517 -0.09102,0.0635 -0.194733,0.103716 -0.103717,0.04022 -0.218017,0.05927 -0.112183,0.01905 -0.2286,0.01905 -0.201083,0 -0.376766,-0.07408 -0.173567,-0.07408 -0.302683,-0.2159 -0.127,-0.141817 -0.201084,-0.347134 -0.07408,-0.207433 -0.07408,-0.469899 0,-0.239184 0.06562,-0.442384 0.06773,-0.2032 0.19685,-0.34925 0.131233,-0.148166 0.321733,-0.230716 0.1905,-0.08467 0.436033,-0.08467 0.230717,0 0.4064,0.07408 0.175683,0.07408 0.313267,0.20955 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path856" />
      <path
         d="m 51.290611,92.926719 q -0.26035,0 -0.402166,-0.14605 -0.1397,-0.14605 -0.1397,-0.416983 v -1.286933 h -0.249767 q -0.03598,0 -0.06138,-0.02117 -0.02328,-0.02328 -0.02328,-0.06773 v -0.167217 l 0.34925,-0.04868 0.09313,-0.64135 q 0.0085,-0.03598 0.03175,-0.05503 0.0254,-0.02117 0.0635,-0.02117 h 0.20955 v 0.721783 h 0.6096 v 0.300567 h -0.6096 v 1.259416 q 0,0.127 0.06138,0.1905 0.0635,0.06138 0.160867,0.06138 0.05715,0 0.09737,-0.01482 0.04233,-0.01482 0.07197,-0.03175 0.02963,-0.01905 0.0508,-0.03387 0.02117,-0.01482 0.0381,-0.01482 0.02117,0 0.03175,0.01058 0.0127,0.0085 0.0254,0.02963 l 0.122767,0.198967 q -0.1016,0.09313 -0.2413,0.143933 -0.1397,0.0508 -0.289984,0.0508 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path858" />
    </g>
  </g>
</svg>
`;
  }

  function copyTextSvgCs() {
    return `
<svg
   xmlns:dc="http://purl.org/dc/elements/1.1/"
   xmlns:cc="http://creativecommons.org/ns#"
   xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
   xmlns:svg="http://www.w3.org/2000/svg"
   xmlns="http://www.w3.org/2000/svg"
   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
   width="31.976746mm"
   height="3.8925498mm"
   viewBox="0 0 31.976746 3.8925497"
   version="1.1"
   id="svg8"
   sodipodi:docname="kopirovat-projekt.svg"
   inkscape:version="0.92.2 5c3e80d, 2017-08-06">
  <defs
     id="defs2" />
  <sodipodi:namedview
     id="base"
     pagecolor="#ffffff"
     bordercolor="#666666"
     borderopacity="1.0"
     inkscape:pageopacity="0.0"
     inkscape:pageshadow="2"
     inkscape:zoom="5.6"
     inkscape:cx="16.704522"
     inkscape:cy="0.64593284"
     inkscape:document-units="mm"
     inkscape:current-layer="layer1"
     showgrid="false"
     fit-margin-top="0"
     fit-margin-left="0"
     fit-margin-right="0"
     fit-margin-bottom="0"
     inkscape:window-width="1634"
     inkscape:window-height="1005"
     inkscape:window-x="46"
     inkscape:window-y="1"
     inkscape:window-maximized="1" />
  <metadata
     id="metadata5">
    <rdf:RDF>
      <cc:Work
         rdf:about="">
        <dc:format>image/svg+xml</dc:format>
        <dc:type
           rdf:resource="http://purl.org/dc/dcmitype/StillImage" />
        <dc:title></dc:title>
      </cc:Work>
    </rdf:RDF>
  </metadata>
  <g
     inkscape:label="Layer 1"
     inkscape:groupmode="layer"
     id="layer1"
     transform="translate(-28.344888,-89.768653)">
    <g
       aria-label="Kopírovat projekt"
       style="font-style:normal;font-variant:normal;font-weight:500;font-stretch:normal;font-size:4.23333311px;line-height:1.5;font-family:Lato;-inkscape-font-specification:'Lato Medium';letter-spacing:0px;word-spacing:0px;fill:#253746;fill-opacity:1;stroke:none;stroke-width:0.26458332"
       id="text817">
      <path
         d="m 28.795738,91.16777 h 0.148166 q 0.08043,0 0.129117,-0.01905 0.0508,-0.02117 0.09102,-0.06985 l 0.967316,-1.12395 q 0.04657,-0.05715 0.09525,-0.07832 0.04868,-0.02328 0.12065,-0.02328 h 0.385234 l -1.126067,1.2954 q -0.04233,0.05503 -0.08467,0.0889 -0.04022,0.03387 -0.08467,0.05715 0.116416,0.04022 0.2032,0.162983 l 1.170516,1.4351 h -0.391583 q -0.04233,0 -0.07408,-0.0063 -0.02963,-0.0063 -0.05292,-0.01693 -0.02117,-0.0127 -0.04022,-0.02963 -0.01693,-0.01693 -0.03175,-0.04022 l -1.001183,-1.185333 q -0.02117,-0.02752 -0.04233,-0.04657 -0.02117,-0.01905 -0.04868,-0.02963 -0.02752,-0.0127 -0.0635,-0.01693 -0.03598,-0.0063 -0.08467,-0.0063 h -0.18415 v 1.37795 h -0.45085 V 89.85332 h 0.45085 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path861" />
      <path
         d="m 31.847376,90.708453 q 0.237066,0 0.427566,0.07832 0.192617,0.0762 0.325967,0.22225 0.135466,0.143933 0.207433,0.34925 0.07197,0.2032 0.07197,0.4572 0,0.253999 -0.07197,0.459316 -0.07197,0.205317 -0.207433,0.34925 -0.13335,0.143933 -0.325967,0.22225 -0.1905,0.0762 -0.427566,0.0762 -0.239184,0 -0.4318,-0.0762 -0.1905,-0.07832 -0.325967,-0.22225 -0.135467,-0.143933 -0.20955,-0.34925 -0.07197,-0.205317 -0.07197,-0.459316 0,-0.254 0.07197,-0.4572 0.07408,-0.205317 0.20955,-0.34925 0.135467,-0.14605 0.325967,-0.22225 0.192616,-0.07832 0.4318,-0.07832 z m 0,1.8923 q 0.304799,0 0.455083,-0.205317 0.150283,-0.205317 0.150283,-0.57785 0,-0.372533 -0.150283,-0.57785 -0.150284,-0.207433 -0.455083,-0.207433 -0.309034,0 -0.461434,0.207433 -0.150283,0.205317 -0.150283,0.57785 0,0.372533 0.150283,0.57785 0.1524,0.205317 0.461434,0.205317 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path863" />
      <path
         d="m 33.749664,92.363686 q 0.1016,0.13335 0.218016,0.186267 0.118534,0.05292 0.264584,0.05292 0.283633,0 0.43815,-0.2032 0.156633,-0.205316 0.156633,-0.596899 0,-0.205317 -0.03598,-0.34925 -0.03387,-0.14605 -0.1016,-0.237067 -0.06562,-0.09313 -0.162984,-0.135467 -0.09737,-0.04445 -0.220133,-0.04445 -0.179917,0 -0.313267,0.08043 -0.131233,0.08043 -0.243416,0.2286 z m -0.02117,-1.299633 q 0.06773,-0.08043 0.143933,-0.14605 0.07832,-0.06773 0.167217,-0.1143 0.0889,-0.04868 0.188383,-0.07408 0.1016,-0.02752 0.2159,-0.02752 0.18415,0 0.332317,0.07197 0.150283,0.07197 0.256117,0.211666 0.105833,0.1397 0.162983,0.345017 0.05927,0.205317 0.05927,0.472017 0,0.239183 -0.06562,0.444499 -0.0635,0.2032 -0.18415,0.353484 -0.118533,0.150283 -0.2921,0.237066 -0.17145,0.08467 -0.38735,0.08467 -0.192617,0 -0.3302,-0.0635 -0.137583,-0.0635 -0.245533,-0.1778 v 0.93345 h -0.41275 V 90.74232 h 0.24765 q 0.08678,0 0.10795,0.08255 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path865" />
      <path
         d="m 36.15208,90.74232 v 2.150533 H 35.737213 V 90.74232 Z m 0.448733,-0.922867 -0.50165,0.5461 q -0.03175,0.03598 -0.06138,0.0508 -0.02963,0.0127 -0.07832,0.0127 h -0.249767 l 0.313267,-0.512233 q 0.02963,-0.04868 0.0635,-0.07197 0.03598,-0.0254 0.110067,-0.0254 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path867" />
      <path
         d="m 37.141158,91.15507 q 0.103717,-0.211667 0.249767,-0.332317 0.14605,-0.12065 0.351366,-0.12065 0.06985,0 0.131234,0.01693 0.0635,0.01482 0.110066,0.04657 l -0.02752,0.31115 q -0.01482,0.05715 -0.06985,0.05715 -0.02963,0 -0.0889,-0.01058 -0.05927,-0.0127 -0.127,-0.0127 -0.09948,0 -0.175684,0.02963 -0.0762,0.02752 -0.137583,0.08467 -0.05927,0.05503 -0.105833,0.137583 -0.04657,0.08043 -0.08678,0.18415 v 1.3462 h -0.41275 V 90.74232 h 0.237067 q 0.06773,0 0.09102,0.0254 0.0254,0.02328 0.03598,0.08467 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path869" />
      <path
         d="m 39.139953,90.708453 q 0.237067,0 0.427567,0.07832 0.192617,0.0762 0.325967,0.22225 0.135466,0.143933 0.207433,0.34925 0.07197,0.2032 0.07197,0.4572 0,0.253999 -0.07197,0.459316 -0.07197,0.205317 -0.207433,0.34925 -0.13335,0.143933 -0.325967,0.22225 -0.1905,0.0762 -0.427567,0.0762 -0.239183,0 -0.431799,-0.0762 -0.1905,-0.07832 -0.325967,-0.22225 -0.135467,-0.143933 -0.20955,-0.34925 -0.07197,-0.205317 -0.07197,-0.459316 0,-0.254 0.07197,-0.4572 0.07408,-0.205317 0.20955,-0.34925 0.135467,-0.14605 0.325967,-0.22225 0.192616,-0.07832 0.431799,-0.07832 z m 0,1.8923 q 0.3048,0 0.455084,-0.205317 0.150283,-0.205317 0.150283,-0.57785 0,-0.372533 -0.150283,-0.57785 -0.150284,-0.207433 -0.455084,-0.207433 -0.309033,0 -0.461433,0.207433 -0.150283,0.205317 -0.150283,0.57785 0,0.372533 0.150283,0.57785 0.1524,0.205317 0.461433,0.205317 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path871" />
      <path
         d="m 42.438514,90.74232 -0.872067,2.150533 H 41.193914 L 40.321847,90.74232 h 0.340783 q 0.04868,0 0.08043,0.02328 0.03175,0.02328 0.04233,0.05927 l 0.51435,1.320799 q 0.02752,0.08255 0.04657,0.1651 0.02117,0.08043 0.0381,0.160867 0.01693,-0.08043 0.0381,-0.160867 0.02117,-0.08043 0.0508,-0.1651 l 0.5207,-1.320799 q 0.0127,-0.03598 0.04445,-0.05927 0.03175,-0.02328 0.0762,-0.02328 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path873" />
      <path
         d="m 43.877053,91.938236 q -0.251883,0.0085 -0.427567,0.04022 -0.175683,0.02963 -0.28575,0.08043 -0.110066,0.0508 -0.15875,0.12065 -0.04868,0.06773 -0.04868,0.1524 0,0.08043 0.0254,0.1397 0.02752,0.05715 0.07197,0.09525 0.04657,0.03598 0.10795,0.05292 0.06138,0.01693 0.13335,0.01693 0.09525,0 0.173566,-0.01905 0.08043,-0.01905 0.150284,-0.05292 0.06985,-0.03598 0.13335,-0.08678 0.0635,-0.0508 0.124883,-0.116417 z m -1.210733,-0.89535 q 0.179916,-0.17145 0.389466,-0.256116 0.211667,-0.08467 0.46355,-0.08467 0.18415,0 0.325967,0.06138 0.141817,0.05927 0.239183,0.167217 0.09737,0.10795 0.14605,0.258233 0.0508,0.150284 0.0508,0.332317 v 1.3716 h -0.18415 q -0.06138,0 -0.09313,-0.01905 -0.03175,-0.02117 -0.0508,-0.0762 l -0.04445,-0.188384 q -0.08255,0.0762 -0.162983,0.135467 -0.08043,0.05715 -0.169334,0.09948 -0.08678,0.04022 -0.186266,0.06138 -0.09948,0.02117 -0.220134,0.02117 -0.127,0 -0.239183,-0.03387 -0.110067,-0.03598 -0.192617,-0.10795 -0.08255,-0.07197 -0.131233,-0.179917 -0.04657,-0.10795 -0.04657,-0.251883 0,-0.127 0.06773,-0.243417 0.06985,-0.118533 0.224366,-0.211666 0.156634,-0.09313 0.4064,-0.1524 0.251884,-0.05927 0.618067,-0.06773 v -0.156633 q 0,-0.243417 -0.103717,-0.364067 -0.103716,-0.12065 -0.3048,-0.12065 -0.135466,0 -0.2286,0.03387 -0.09102,0.03387 -0.15875,0.0762 -0.06562,0.04022 -0.116416,0.07408 -0.04868,0.03387 -0.1016,0.03387 -0.04233,0 -0.07408,-0.02328 -0.02963,-0.02328 -0.04868,-0.05503 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path875" />
      <path
         d="m 45.486315,92.926719 q -0.26035,0 -0.402167,-0.14605 -0.1397,-0.14605 -0.1397,-0.416983 v -1.286933 h -0.249767 q -0.03598,0 -0.06138,-0.02117 -0.02328,-0.02328 -0.02328,-0.06773 v -0.167217 l 0.34925,-0.04868 0.09313,-0.64135 q 0.0085,-0.03598 0.03175,-0.05503 0.0254,-0.02117 0.0635,-0.02117 h 0.20955 v 0.721783 h 0.6096 v 0.300567 h -0.6096 v 1.259416 q 0,0.127 0.06138,0.1905 0.0635,0.06138 0.160867,0.06138 0.05715,0 0.09737,-0.01482 0.04233,-0.01482 0.07197,-0.03175 0.02963,-0.01905 0.0508,-0.03387 0.02117,-0.01482 0.0381,-0.01482 0.02117,0 0.03175,0.01058 0.0127,0.0085 0.0254,0.02963 l 0.122767,0.198967 q -0.1016,0.09313 -0.2413,0.143933 -0.1397,0.0508 -0.289983,0.0508 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path877" />
      <path
         d="m 47.822189,92.363686 q 0.1016,0.13335 0.218016,0.186267 0.118534,0.05292 0.264584,0.05292 0.283633,0 0.43815,-0.2032 0.156633,-0.205316 0.156633,-0.596899 0,-0.205317 -0.03598,-0.34925 -0.03387,-0.14605 -0.1016,-0.237067 -0.06562,-0.09313 -0.162984,-0.135467 -0.09737,-0.04445 -0.220133,-0.04445 -0.179917,0 -0.313267,0.08043 -0.131233,0.08043 -0.243416,0.2286 z m -0.02117,-1.299633 q 0.06773,-0.08043 0.143933,-0.14605 0.07832,-0.06773 0.167217,-0.1143 0.0889,-0.04868 0.188383,-0.07408 0.1016,-0.02752 0.2159,-0.02752 0.18415,0 0.332317,0.07197 0.150283,0.07197 0.256117,0.211666 0.105833,0.1397 0.162983,0.345017 0.05927,0.205317 0.05927,0.472017 0,0.239183 -0.06562,0.444499 -0.0635,0.2032 -0.18415,0.353484 -0.118533,0.150283 -0.2921,0.237066 -0.17145,0.08467 -0.38735,0.08467 -0.192617,0 -0.3302,-0.0635 -0.137583,-0.0635 -0.245533,-0.1778 v 0.93345 h -0.41275 V 90.74232 h 0.24765 q 0.08678,0 0.10795,0.08255 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path879" />
      <path
         d="m 50.180156,91.15507 q 0.103716,-0.211667 0.249766,-0.332317 0.14605,-0.12065 0.351367,-0.12065 0.06985,0 0.131233,0.01693 0.0635,0.01482 0.110067,0.04657 l -0.02752,0.31115 q -0.01482,0.05715 -0.06985,0.05715 -0.02963,0 -0.0889,-0.01058 -0.05927,-0.0127 -0.127,-0.0127 -0.09948,0 -0.175683,0.02963 -0.0762,0.02752 -0.137583,0.08467 -0.05927,0.05503 -0.105834,0.137583 -0.04657,0.08043 -0.08678,0.18415 v 1.3462 h -0.41275 V 90.74232 h 0.237067 q 0.06773,0 0.09102,0.0254 0.0254,0.02328 0.03598,0.08467 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path881" />
      <path
         d="m 52.17895,90.708453 q 0.237067,0 0.427567,0.07832 0.192616,0.0762 0.325966,0.22225 0.135467,0.143933 0.207434,0.34925 0.07197,0.2032 0.07197,0.4572 0,0.253999 -0.07197,0.459316 -0.07197,0.205317 -0.207434,0.34925 -0.13335,0.143933 -0.325966,0.22225 -0.1905,0.0762 -0.427567,0.0762 -0.239183,0 -0.4318,-0.0762 -0.1905,-0.07832 -0.325966,-0.22225 -0.135467,-0.143933 -0.20955,-0.34925 -0.07197,-0.205317 -0.07197,-0.459316 0,-0.254 0.07197,-0.4572 0.07408,-0.205317 0.20955,-0.34925 0.135466,-0.14605 0.325966,-0.22225 0.192617,-0.07832 0.4318,-0.07832 z m 0,1.8923 q 0.3048,0 0.455084,-0.205317 0.150283,-0.205317 0.150283,-0.57785 0,-0.372533 -0.150283,-0.57785 -0.150284,-0.207433 -0.455084,-0.207433 -0.309033,0 -0.461433,0.207433 -0.150283,0.205317 -0.150283,0.57785 0,0.372533 0.150283,0.57785 0.1524,0.205317 0.461433,0.205317 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path883" />
      <path
         d="m 54.100287,90.74232 v 2.285999 q 0,0.13335 -0.03598,0.24765 -0.03387,0.116417 -0.110067,0.201084 -0.07408,0.08678 -0.194733,0.135466 -0.118534,0.04868 -0.287867,0.04868 -0.06985,0 -0.127,-0.01058 -0.05927,-0.01058 -0.118533,-0.02963 l 0.01693,-0.224367 q 0.0085,-0.04022 0.0381,-0.04445 0.02752,-0.0042 0.10795,-0.0042 0.162983,0 0.230717,-0.07408 0.06773,-0.07408 0.06773,-0.245534 V 90.74232 Z m 0.07832,-0.664634 q 0,0.05715 -0.02328,0.110067 -0.02328,0.0508 -0.0635,0.09102 -0.04022,0.0381 -0.09313,0.06138 -0.0508,0.02117 -0.110067,0.02117 -0.05715,0 -0.10795,-0.02117 -0.0508,-0.02328 -0.09102,-0.06138 -0.0381,-0.04022 -0.06138,-0.09102 -0.02117,-0.05292 -0.02117,-0.110067 0,-0.05927 0.02117,-0.110066 0.02328,-0.05292 0.06138,-0.09102 0.04022,-0.04022 0.09102,-0.06138 0.0508,-0.02328 0.10795,-0.02328 0.05927,0 0.110067,0.02328 0.05292,0.02117 0.09313,0.06138 0.04022,0.0381 0.0635,0.09102 0.02328,0.0508 0.02328,0.110066 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path885" />
      <path
         d="m 56.126533,91.578403 q 0,-0.122767 -0.03598,-0.226483 -0.03387,-0.103717 -0.1016,-0.179917 -0.06773,-0.0762 -0.1651,-0.118533 -0.09737,-0.04233 -0.224367,-0.04233 -0.26035,0 -0.410633,0.150284 -0.148167,0.150283 -0.188384,0.416983 z m 0.340783,1.007533 q -0.0762,0.0889 -0.175683,0.154517 -0.09948,0.0635 -0.211667,0.103716 -0.112183,0.04022 -0.232833,0.05927 -0.118533,0.01905 -0.23495,0.01905 -0.22225,0 -0.41275,-0.07408 -0.188383,-0.0762 -0.328083,-0.220134 -0.137584,-0.14605 -0.2159,-0.359833 -0.0762,-0.2159 -0.0762,-0.4953 0,-0.224366 0.06985,-0.416983 0.06985,-0.194733 0.198966,-0.338667 0.131234,-0.143933 0.319617,-0.226483 0.188383,-0.08255 0.423333,-0.08255 0.19685,0 0.36195,0.06562 0.167217,0.0635 0.287867,0.186266 0.12065,0.122767 0.188383,0.302684 0.06985,0.179916 0.06985,0.410633 0,0.09525 -0.02117,0.129117 -0.02117,0.03175 -0.07832,0.03175 h -1.4097 q 0.0063,0.192616 0.05503,0.336549 0.04868,0.141817 0.13335,0.237067 0.08678,0.09525 0.205317,0.141817 0.118533,0.04657 0.264583,0.04657 0.137584,0 0.237067,-0.03175 0.1016,-0.03175 0.173567,-0.06773 0.07408,-0.0381 0.122766,-0.06985 0.0508,-0.03175 0.0889,-0.03175 0.0508,0 0.07832,0.0381 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path887" />
      <path
         d="m 57.355457,89.768653 v 1.826683 h 0.09737 q 0.04445,0 0.07408,-0.0127 0.02963,-0.0127 0.06138,-0.0508 l 0.643467,-0.709083 q 0.02963,-0.04022 0.06562,-0.05927 0.03598,-0.02117 0.09102,-0.02117 h 0.376767 l -0.759884,0.83185 q -0.06138,0.07832 -0.131233,0.12065 0.04022,0.02752 0.06985,0.0635 0.03175,0.03598 0.06138,0.07832 l 0.808567,1.056217 h -0.370417 q -0.0508,0 -0.0889,-0.01693 -0.03598,-0.01693 -0.06562,-0.06138 l -0.664634,-0.8636 q -0.03175,-0.04868 -0.0635,-0.06138 -0.03175,-0.01482 -0.09525,-0.01482 h -0.110066 v 1.018117 h -0.41275 v -3.1242 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path889" />
      <path
         d="m 59.79035,92.926719 q -0.26035,0 -0.402167,-0.14605 -0.1397,-0.14605 -0.1397,-0.416983 v -1.286933 h -0.249766 q -0.03598,0 -0.06138,-0.02117 -0.02328,-0.02328 -0.02328,-0.06773 v -0.167217 l 0.34925,-0.04868 0.09313,-0.64135 q 0.0085,-0.03598 0.03175,-0.05503 0.0254,-0.02117 0.0635,-0.02117 h 0.20955 v 0.721783 h 0.6096 v 0.300567 h -0.6096 v 1.259416 q 0,0.127 0.06138,0.1905 0.0635,0.06138 0.160866,0.06138 0.05715,0 0.09737,-0.01482 0.04233,-0.01482 0.07197,-0.03175 0.02963,-0.01905 0.0508,-0.03387 0.02117,-0.01482 0.0381,-0.01482 0.02117,0 0.03175,0.01058 0.0127,0.0085 0.0254,0.02963 l 0.122766,0.198967 q -0.1016,0.09313 -0.2413,0.143933 -0.1397,0.0508 -0.289983,0.0508 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path891" />
    </g>
  </g>
</svg>
`;
  }

  function viewLargerSvgEn() {
    return `
<svg
   xmlns:dc="http://purl.org/dc/elements/1.1/"
   xmlns:cc="http://creativecommons.org/ns#"
   xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
   xmlns:svg="http://www.w3.org/2000/svg"
   xmlns="http://www.w3.org/2000/svg"
   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
   width="36.77457mm"
   height="3.8713832mm"
   viewBox="0 0 36.774571 3.8713831"
   version="1.1"
   id="svg8"
   sodipodi:docname="larger-version.svg"
   inkscape:version="0.92.2 5c3e80d, 2017-08-06">
  <defs
     id="defs2" />
  <sodipodi:namedview
     id="base"
     pagecolor="#ffffff"
     bordercolor="#666666"
     borderopacity="1.0"
     inkscape:pageopacity="0.0"
     inkscape:pageshadow="2"
     inkscape:zoom="5.6"
     inkscape:cx="35.698276"
     inkscape:cy="0.6539328"
     inkscape:document-units="mm"
     inkscape:current-layer="layer1"
     showgrid="false"
     fit-margin-top="0"
     fit-margin-left="0"
     fit-margin-right="0"
     fit-margin-bottom="0"
     inkscape:window-width="1634"
     inkscape:window-height="1005"
     inkscape:window-x="46"
     inkscape:window-y="1"
     inkscape:window-maximized="1" />
  <metadata
     id="metadata5">
    <rdf:RDF>
      <cc:Work
         rdf:about="">
        <dc:format>image/svg+xml</dc:format>
        <dc:type
           rdf:resource="http://purl.org/dc/dcmitype/StillImage" />
        <dc:title></dc:title>
      </cc:Work>
    </rdf:RDF>
  </metadata>
  <g
     inkscape:label="Layer 1"
     inkscape:groupmode="layer"
     id="layer1"
     transform="translate(-27.974471,-89.791936)">
    <g
       aria-label="View Larger Version"
       style="font-style:normal;font-variant:normal;font-weight:500;font-stretch:normal;font-size:4.23333311px;line-height:1.5;font-family:Lato;-inkscape-font-specification:'Lato Medium';letter-spacing:0px;word-spacing:0px;fill:#253746;fill-opacity:1;stroke:none;stroke-width:0.26458332"
       id="text817">
      <path
         d="m 30.851021,89.85332 -1.236133,3.039533 H 29.210604 L 27.974471,89.85332 h 0.359833 q 0.05927,0 0.09525,0.02963 0.0381,0.02963 0.05715,0.0762 l 0.821267,2.065866 q 0.02963,0.0762 0.05715,0.167217 0.02963,0.09102 0.05292,0.1905 0.02117,-0.09948 0.04657,-0.1905 0.0254,-0.09102 0.05503,-0.167217 l 0.81915,-2.065866 q 0.01482,-0.04233 0.05292,-0.07408 0.04022,-0.03175 0.09737,-0.03175 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path913" />
      <path
         d="m 31.577633,90.74232 v 2.150533 h -0.41275 V 90.74232 Z m 0.07832,-0.664634 q 0,0.05715 -0.02328,0.110067 -0.02328,0.0508 -0.0635,0.09102 -0.0381,0.0381 -0.09102,0.06138 -0.05292,0.02117 -0.110066,0.02117 -0.05715,0 -0.10795,-0.02117 -0.0508,-0.02328 -0.09102,-0.06138 -0.0381,-0.04022 -0.06138,-0.09102 -0.02117,-0.05292 -0.02117,-0.110067 0,-0.05927 0.02117,-0.110066 0.02328,-0.05292 0.06138,-0.09102 0.04022,-0.04022 0.09102,-0.06138 0.0508,-0.02328 0.10795,-0.02328 0.05715,0 0.110066,0.02328 0.05292,0.02117 0.09102,0.06138 0.04022,0.0381 0.0635,0.09102 0.02328,0.0508 0.02328,0.110066 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path915" />
      <path
         d="m 33.603878,91.578403 q 0,-0.122767 -0.03598,-0.226483 -0.03387,-0.103717 -0.1016,-0.179917 -0.06773,-0.0762 -0.1651,-0.118533 -0.09737,-0.04233 -0.224367,-0.04233 -0.26035,0 -0.410633,0.150284 -0.148167,0.150283 -0.188384,0.416983 z m 0.340783,1.007533 q -0.0762,0.0889 -0.175683,0.154517 -0.09948,0.0635 -0.211667,0.103716 -0.112183,0.04022 -0.232833,0.05927 -0.118533,0.01905 -0.23495,0.01905 -0.22225,0 -0.41275,-0.07408 -0.188383,-0.0762 -0.328083,-0.220134 -0.137584,-0.14605 -0.2159,-0.359833 -0.0762,-0.2159 -0.0762,-0.4953 0,-0.224366 0.06985,-0.416983 0.06985,-0.194733 0.198966,-0.338667 0.131234,-0.143933 0.319617,-0.226483 0.188383,-0.08255 0.423333,-0.08255 0.19685,0 0.36195,0.06562 0.167217,0.0635 0.287867,0.186266 0.12065,0.122767 0.188383,0.302684 0.06985,0.179916 0.06985,0.410633 0,0.09525 -0.02117,0.129117 -0.02117,0.03175 -0.07832,0.03175 h -1.4097 q 0.0064,0.192616 0.05503,0.336549 0.04868,0.141817 0.13335,0.237067 0.08678,0.09525 0.205317,0.141817 0.118533,0.04657 0.264583,0.04657 0.137584,0 0.237067,-0.03175 0.1016,-0.03175 0.173567,-0.06773 0.07408,-0.0381 0.122766,-0.06985 0.0508,-0.03175 0.0889,-0.03175 0.0508,0 0.07832,0.0381 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path917" />
      <path
         d="m 37.386097,90.74232 -0.69215,2.150533 h -0.3302 q -0.05927,0 -0.08043,-0.07832 l -0.452967,-1.401233 q -0.01693,-0.05292 -0.02963,-0.103717 -0.0127,-0.05292 -0.02328,-0.105833 -0.01905,0.110067 -0.05292,0.213783 l -0.459317,1.397 q -0.02117,0.07832 -0.09102,0.07832 H 34.860914 L 34.166647,90.74232 h 0.325967 q 0.04868,0 0.08043,0.02328 0.03387,0.02328 0.04445,0.05927 l 0.38735,1.320799 q 0.01905,0.08043 0.03387,0.156634 0.01482,0.0762 0.02752,0.1524 0.01905,-0.0762 0.04022,-0.1524 0.02328,-0.0762 0.04657,-0.156634 l 0.429683,-1.329266 q 0.01058,-0.03598 0.04022,-0.05715 0.02963,-0.02328 0.07197,-0.02328 h 0.179917 q 0.04657,0 0.0762,0.02328 0.03175,0.02117 0.04233,0.05715 l 0.4191,1.329266 q 0.02328,0.08043 0.04445,0.15875 0.02117,0.0762 0.0381,0.154517 0.0127,-0.0762 0.02963,-0.1524 0.01693,-0.07832 0.0381,-0.160867 l 0.3937,-1.320799 q 0.01058,-0.03598 0.04233,-0.05927 0.03387,-0.02328 0.0762,-0.02328 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path919" />
      <path
         d="m 40.544097,92.513969 v 0.378884 h -1.7399 V 89.85332 h 0.45085 v 2.660649 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path921" />
      <path
         d="m 42.058043,91.938236 q -0.251883,0.0085 -0.427566,0.04022 -0.175684,0.02963 -0.28575,0.08043 -0.110067,0.0508 -0.15875,0.12065 -0.04868,0.06773 -0.04868,0.1524 0,0.08043 0.0254,0.1397 0.02752,0.05715 0.07197,0.09525 0.04657,0.03598 0.10795,0.05292 0.06138,0.01693 0.13335,0.01693 0.09525,0 0.173567,-0.01905 0.08043,-0.01905 0.150283,-0.05292 0.06985,-0.03598 0.13335,-0.08678 0.0635,-0.0508 0.124883,-0.116417 z m -1.210733,-0.89535 q 0.179917,-0.17145 0.389467,-0.256116 0.211666,-0.08467 0.46355,-0.08467 0.18415,0 0.325966,0.06138 0.141817,0.05927 0.239184,0.167217 0.09737,0.10795 0.14605,0.258233 0.0508,0.150284 0.0508,0.332317 v 1.3716 h -0.18415 q -0.06138,0 -0.09313,-0.01905 -0.03175,-0.02117 -0.0508,-0.0762 l -0.04445,-0.188384 q -0.08255,0.0762 -0.162983,0.135467 -0.08043,0.05715 -0.169333,0.09948 -0.08678,0.04022 -0.186267,0.06138 -0.09948,0.02117 -0.220133,0.02117 -0.127,0 -0.239184,-0.03387 -0.110066,-0.03598 -0.192616,-0.10795 -0.08255,-0.07197 -0.131234,-0.179917 -0.04657,-0.10795 -0.04657,-0.251883 0,-0.127 0.06773,-0.243417 0.06985,-0.118533 0.224367,-0.211666 0.156633,-0.09313 0.4064,-0.1524 0.251883,-0.05927 0.618066,-0.06773 v -0.156633 q 0,-0.243417 -0.103716,-0.364067 -0.103717,-0.12065 -0.3048,-0.12065 -0.135467,0 -0.2286,0.03387 -0.09102,0.03387 -0.15875,0.0762 -0.06562,0.04022 -0.116417,0.07408 -0.04868,0.03387 -0.1016,0.03387 -0.04233,0 -0.07408,-0.02328 -0.02963,-0.02328 -0.04868,-0.05503 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path923" />
      <path
         d="m 43.408476,91.15507 q 0.103716,-0.211667 0.249766,-0.332317 0.14605,-0.12065 0.351367,-0.12065 0.06985,0 0.131233,0.01693 0.0635,0.01482 0.110067,0.04657 l -0.02752,0.31115 q -0.01482,0.05715 -0.06985,0.05715 -0.02963,0 -0.0889,-0.01058 -0.05927,-0.0127 -0.127,-0.0127 -0.09948,0 -0.175683,0.02963 -0.0762,0.02752 -0.137583,0.08467 -0.05927,0.05503 -0.105834,0.137583 -0.04657,0.08043 -0.08678,0.18415 v 1.3462 h -0.41275 V 90.74232 h 0.237067 q 0.06773,0 0.09102,0.0254 0.0254,0.02328 0.03598,0.08467 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path925" />
      <path
         d="m 45.287744,91.819703 q 0.110067,0 0.192617,-0.02963 0.08467,-0.02963 0.1397,-0.08255 0.05715,-0.05503 0.08467,-0.131234 0.02963,-0.0762 0.02963,-0.167216 0,-0.186267 -0.1143,-0.296334 -0.112183,-0.112183 -0.332317,-0.112183 -0.218016,0 -0.332316,0.112183 -0.112183,0.110067 -0.112183,0.296334 0,0.09102 0.02752,0.167216 0.02963,0.07408 0.08467,0.129117 0.05715,0.05292 0.1397,0.08467 0.08467,0.02963 0.192616,0.02963 z m 0.658284,1.185333 q 0,-0.0762 -0.04233,-0.12065 -0.04233,-0.04657 -0.116416,-0.07197 -0.07197,-0.02752 -0.169334,-0.0381 -0.09737,-0.0127 -0.205316,-0.01905 -0.105834,-0.0063 -0.218017,-0.01058 -0.112183,-0.0063 -0.2159,-0.02117 -0.110066,0.05503 -0.182033,0.13335 -0.06985,0.07832 -0.06985,0.18415 0,0.06773 0.03387,0.127 0.03598,0.05927 0.10795,0.1016 0.07408,0.04445 0.184149,0.06773 0.112184,0.0254 0.2667,0.0254 0.1524,0 0.268817,-0.02752 0.116417,-0.0254 0.194733,-0.07408 0.08043,-0.04657 0.12065,-0.112184 0.04233,-0.06562 0.04233,-0.143933 z m 0.4191,-2.182283 v 0.154517 q 0,0.0762 -0.09525,0.09525 l -0.230717,0.03387 q 0.02963,0.06562 0.04657,0.1397 0.01693,0.07197 0.01693,0.1524 0,0.15875 -0.06138,0.287867 -0.06138,0.127 -0.169334,0.218017 -0.10795,0.09102 -0.258233,0.139699 -0.148167,0.04868 -0.325967,0.04868 -0.14605,0 -0.27305,-0.03175 -0.0635,0.0381 -0.09737,0.08467 -0.03175,0.04445 -0.03175,0.0889 0,0.07408 0.06138,0.110067 0.0635,0.03598 0.162983,0.05292 0.1016,0.01482 0.230717,0.01905 0.131233,0.0042 0.264583,0.01482 0.135467,0.0085 0.264584,0.03387 0.131233,0.02328 0.230716,0.07832 0.1016,0.05292 0.162984,0.148166 0.0635,0.09313 0.0635,0.243417 0,0.1397 -0.06985,0.270933 -0.06773,0.131234 -0.198967,0.232834 -0.131233,0.1016 -0.319617,0.162983 -0.188383,0.06138 -0.427566,0.06138 -0.239184,0 -0.416983,-0.04657 -0.175684,-0.04657 -0.294217,-0.124884 -0.116417,-0.07832 -0.175683,-0.182033 -0.05715,-0.103717 -0.05715,-0.2159 0,-0.156633 0.09737,-0.264583 0.09737,-0.110067 0.268817,-0.17145 -0.09313,-0.04233 -0.148167,-0.1143 -0.05503,-0.07408 -0.05503,-0.194734 0,-0.04657 0.01693,-0.09525 0.01693,-0.0508 0.0508,-0.09948 0.03598,-0.0508 0.08678,-0.09525 0.05292,-0.04445 0.12065,-0.08043 -0.15875,-0.0889 -0.249767,-0.23495 -0.09102,-0.148167 -0.09102,-0.345017 0,-0.15875 0.06138,-0.28575 0.06138,-0.127 0.169333,-0.218016 0.110067,-0.09102 0.26035,-0.1397 0.1524,-0.04868 0.332316,-0.04868 0.2794,0 0.480484,0.116417 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path927" />
      <path
         d="m 48.131156,91.578403 q 0,-0.122767 -0.03598,-0.226483 -0.03387,-0.103717 -0.1016,-0.179917 -0.06773,-0.0762 -0.1651,-0.118533 -0.09737,-0.04233 -0.224367,-0.04233 -0.26035,0 -0.410633,0.150284 -0.148167,0.150283 -0.188383,0.416983 z m 0.340784,1.007533 q -0.0762,0.0889 -0.175684,0.154517 -0.09948,0.0635 -0.211666,0.103716 -0.112184,0.04022 -0.232834,0.05927 -0.118533,0.01905 -0.23495,0.01905 -0.22225,0 -0.41275,-0.07408 -0.188383,-0.0762 -0.328083,-0.220134 -0.137583,-0.14605 -0.2159,-0.359833 -0.0762,-0.2159 -0.0762,-0.4953 0,-0.224366 0.06985,-0.416983 0.06985,-0.194733 0.198967,-0.338667 0.131233,-0.143933 0.319616,-0.226483 0.188384,-0.08255 0.423334,-0.08255 0.19685,0 0.36195,0.06562 0.167216,0.0635 0.287866,0.186266 0.12065,0.122767 0.188384,0.302684 0.06985,0.179916 0.06985,0.410633 0,0.09525 -0.02117,0.129117 -0.02117,0.03175 -0.07832,0.03175 h -1.4097 q 0.0063,0.192616 0.05503,0.336549 0.04868,0.141817 0.13335,0.237067 0.08678,0.09525 0.205316,0.141817 0.118534,0.04657 0.264584,0.04657 0.137583,0 0.237066,-0.03175 0.1016,-0.03175 0.173567,-0.06773 0.07408,-0.0381 0.122767,-0.06985 0.0508,-0.03175 0.0889,-0.03175 0.0508,0 0.07832,0.0381 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path929" />
      <path
         d="m 49.336797,91.15507 q 0.103716,-0.211667 0.249766,-0.332317 0.14605,-0.12065 0.351367,-0.12065 0.06985,0 0.131233,0.01693 0.0635,0.01482 0.110067,0.04657 l -0.02752,0.31115 q -0.01482,0.05715 -0.06985,0.05715 -0.02963,0 -0.0889,-0.01058 -0.05927,-0.0127 -0.127,-0.0127 -0.09948,0 -0.175683,0.02963 -0.0762,0.02752 -0.137583,0.08467 -0.05927,0.05503 -0.105834,0.137583 -0.04657,0.08043 -0.08678,0.18415 v 1.3462 H 48.94733 V 90.74232 h 0.237067 q 0.06773,0 0.09102,0.0254 0.0254,0.02328 0.03598,0.08467 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path931" />
      <path
         d="m 53.91111,89.85332 -1.236133,3.039533 H 52.270693 L 51.03456,89.85332 h 0.359833 q 0.05927,0 0.09525,0.02963 0.0381,0.02963 0.05715,0.0762 l 0.821267,2.065866 q 0.02963,0.0762 0.05715,0.167217 0.02963,0.09102 0.05292,0.1905 0.02117,-0.09948 0.04657,-0.1905 0.0254,-0.09102 0.05503,-0.167217 l 0.81915,-2.065866 q 0.01482,-0.04233 0.05292,-0.07408 0.04022,-0.03175 0.09737,-0.03175 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path933" />
      <path
         d="m 55.307979,91.578403 q 0,-0.122767 -0.03598,-0.226483 -0.03387,-0.103717 -0.1016,-0.179917 -0.06773,-0.0762 -0.1651,-0.118533 -0.09737,-0.04233 -0.224367,-0.04233 -0.26035,0 -0.410633,0.150284 -0.148167,0.150283 -0.188384,0.416983 z m 0.340783,1.007533 q -0.0762,0.0889 -0.175683,0.154517 -0.09948,0.0635 -0.211667,0.103716 -0.112183,0.04022 -0.232833,0.05927 -0.118533,0.01905 -0.23495,0.01905 -0.22225,0 -0.41275,-0.07408 -0.188383,-0.0762 -0.328083,-0.220134 -0.137584,-0.14605 -0.2159,-0.359833 -0.0762,-0.2159 -0.0762,-0.4953 0,-0.224366 0.06985,-0.416983 0.06985,-0.194733 0.198966,-0.338667 0.131234,-0.143933 0.319617,-0.226483 0.188383,-0.08255 0.423333,-0.08255 0.19685,0 0.36195,0.06562 0.167217,0.0635 0.287867,0.186266 0.12065,0.122767 0.188383,0.302684 0.06985,0.179916 0.06985,0.410633 0,0.09525 -0.02117,0.129117 -0.02117,0.03175 -0.07832,0.03175 h -1.4097 q 0.0063,0.192616 0.05503,0.336549 0.04868,0.141817 0.13335,0.237067 0.08678,0.09525 0.205317,0.141817 0.118533,0.04657 0.264583,0.04657 0.137584,0 0.237067,-0.03175 0.1016,-0.03175 0.173567,-0.06773 0.07408,-0.0381 0.122766,-0.06985 0.0508,-0.03175 0.0889,-0.03175 0.0508,0 0.07832,0.0381 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path935" />
      <path
         d="m 56.513619,91.15507 q 0.103717,-0.211667 0.249767,-0.332317 0.14605,-0.12065 0.351367,-0.12065 0.06985,0 0.131233,0.01693 0.0635,0.01482 0.110067,0.04657 l -0.02752,0.31115 q -0.01482,0.05715 -0.06985,0.05715 -0.02963,0 -0.0889,-0.01058 -0.05927,-0.0127 -0.127,-0.0127 -0.09948,0 -0.175683,0.02963 -0.0762,0.02752 -0.137584,0.08467 -0.05927,0.05503 -0.105833,0.137583 -0.04657,0.08043 -0.08678,0.18415 v 1.3462 h -0.41275 V 90.74232 h 0.237066 q 0.06773,0 0.09102,0.0254 0.0254,0.02328 0.03598,0.08467 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path937" />
      <path
         d="m 58.929925,91.112736 q -0.01693,0.02752 -0.03598,0.04022 -0.01905,0.01058 -0.04868,0.01058 -0.03387,0 -0.0762,-0.02328 -0.04022,-0.02328 -0.09948,-0.0508 -0.05715,-0.02752 -0.135466,-0.0508 -0.07832,-0.02328 -0.186267,-0.02328 -0.0889,0 -0.162983,0.02328 -0.07197,0.02117 -0.122767,0.06138 -0.0508,0.0381 -0.07832,0.09313 -0.02752,0.05292 -0.02752,0.1143 0,0.08043 0.04657,0.13335 0.04868,0.05292 0.124883,0.09102 0.07832,0.0381 0.175683,0.06985 0.09948,0.02963 0.201083,0.0635 0.103717,0.03387 0.201084,0.07832 0.09948,0.04233 0.175683,0.10795 0.07832,0.0635 0.124883,0.154516 0.04868,0.09102 0.04868,0.22225 0,0.150284 -0.05503,0.2794 -0.05292,0.127 -0.15875,0.220134 -0.103716,0.09313 -0.258233,0.14605 -0.154517,0.05292 -0.353483,0.05292 -0.22225,0 -0.410633,-0.07408 -0.188384,-0.07408 -0.315384,-0.188383 l 0.09737,-0.15875 q 0.01693,-0.02963 0.04233,-0.04445 0.0254,-0.01693 0.06773,-0.01693 0.04022,0 0.08255,0.02963 0.04233,0.02963 0.1016,0.06562 0.05927,0.03387 0.143933,0.0635 0.08467,0.02752 0.211666,0.02752 0.105834,0 0.18415,-0.0254 0.07832,-0.02752 0.129117,-0.07197 0.05292,-0.04657 0.07832,-0.105833 0.0254,-0.05927 0.0254,-0.124883 0,-0.08467 -0.04868,-0.1397 -0.04657,-0.05715 -0.124883,-0.09737 -0.0762,-0.04022 -0.175683,-0.06985 -0.09948,-0.02963 -0.2032,-0.0635 -0.103717,-0.03387 -0.2032,-0.07832 -0.09948,-0.04445 -0.1778,-0.112184 -0.0762,-0.06773 -0.124883,-0.1651 -0.04657,-0.09737 -0.04657,-0.237066 0,-0.124884 0.0508,-0.239184 0.05292,-0.1143 0.150283,-0.201083 0.09948,-0.08678 0.243417,-0.137583 0.14605,-0.05292 0.332316,-0.05292 0.213784,0 0.385234,0.06773 0.173566,0.06773 0.296333,0.186267 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path939" />
      <path
         d="m 59.929389,90.74232 v 2.150533 h -0.41275 V 90.74232 Z m 0.07832,-0.664634 q 0,0.05715 -0.02328,0.110067 -0.02328,0.0508 -0.0635,0.09102 -0.0381,0.0381 -0.09102,0.06138 -0.05292,0.02117 -0.110066,0.02117 -0.05715,0 -0.10795,-0.02117 -0.0508,-0.02328 -0.09102,-0.06138 -0.0381,-0.04022 -0.06138,-0.09102 -0.02117,-0.05292 -0.02117,-0.110067 0,-0.05927 0.02117,-0.110066 0.02328,-0.05292 0.06138,-0.09102 0.04022,-0.04022 0.09102,-0.06138 0.0508,-0.02328 0.10795,-0.02328 0.05715,0 0.110066,0.02328 0.05292,0.02117 0.09102,0.06138 0.04022,0.0381 0.0635,0.09102 0.02328,0.0508 0.02328,0.110066 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path941" />
      <path
         d="m 61.447635,90.708453 q 0.237066,0 0.427566,0.07832 0.192617,0.0762 0.325967,0.22225 0.135467,0.143933 0.207433,0.34925 0.07197,0.2032 0.07197,0.4572 0,0.253999 -0.07197,0.459316 -0.07197,0.205317 -0.207433,0.34925 -0.13335,0.143933 -0.325967,0.22225 -0.1905,0.0762 -0.427566,0.0762 -0.239184,0 -0.4318,-0.0762 -0.1905,-0.07832 -0.325967,-0.22225 -0.135467,-0.143933 -0.20955,-0.34925 -0.07197,-0.205317 -0.07197,-0.459316 0,-0.254 0.07197,-0.4572 0.07408,-0.205317 0.20955,-0.34925 0.135467,-0.14605 0.325967,-0.22225 0.192616,-0.07832 0.4318,-0.07832 z m 0,1.8923 q 0.3048,0 0.455083,-0.205317 0.150283,-0.205317 0.150283,-0.57785 0,-0.372533 -0.150283,-0.57785 -0.150283,-0.207433 -0.455083,-0.207433 -0.309034,0 -0.461434,0.207433 -0.150283,0.205317 -0.150283,0.57785 0,0.372533 0.150283,0.57785 0.1524,0.205317 0.461434,0.205317 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path943" />
      <path
         d="m 63.324523,91.04077 q 0.06985,-0.07408 0.14605,-0.135467 0.0762,-0.06138 0.160867,-0.103717 0.08678,-0.04445 0.18415,-0.06773 0.09948,-0.0254 0.211667,-0.0254 0.1778,0 0.31115,0.05927 0.135466,0.05927 0.226483,0.167216 0.09102,0.105834 0.137583,0.256117 0.04657,0.150283 0.04657,0.332317 v 1.369483 H 64.334173 V 91.52337 q 0,-0.230717 -0.105833,-0.357717 -0.105833,-0.129117 -0.32385,-0.129117 -0.15875,0 -0.29845,0.0762 -0.137583,0.07408 -0.256117,0.2032 v 1.576917 h -0.41275 V 90.74232 h 0.24765 q 0.08678,0 0.10795,0.08255 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path945" />
    </g>
  </g>
</svg>
`;
  }

  function viewLargerSvgCs() {
    return `<svg
   xmlns:dc="http://purl.org/dc/elements/1.1/"
   xmlns:cc="http://creativecommons.org/ns#"
   xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
   xmlns:svg="http://www.w3.org/2000/svg"
   xmlns="http://www.w3.org/2000/svg"
   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
   width="34.704288mm"
   height="3.8459799mm"
   viewBox="0 0 34.704289 3.8459798"
   version="1.1"
   id="svg8"
   sodipodi:docname="vetsi-verzi.svg"
   inkscape:version="0.92.2 5c3e80d, 2017-08-06">
  <defs
     id="defs2" />
  <sodipodi:namedview
     id="base"
     pagecolor="#ffffff"
     bordercolor="#666666"
     borderopacity="1.0"
     inkscape:pageopacity="0.0"
     inkscape:pageshadow="2"
     inkscape:zoom="5.6"
     inkscape:cx="35.314276"
     inkscape:cy="0.46993363"
     inkscape:document-units="mm"
     inkscape:current-layer="layer1"
     showgrid="false"
     fit-margin-top="0"
     fit-margin-left="0"
     fit-margin-right="0"
     fit-margin-bottom="0"
     inkscape:window-width="1634"
     inkscape:window-height="1005"
     inkscape:window-x="46"
     inkscape:window-y="1"
     inkscape:window-maximized="1" />
  <metadata
     id="metadata5">
    <rdf:RDF>
      <cc:Work
         rdf:about="">
        <dc:format>image/svg+xml</dc:format>
        <dc:type
           rdf:resource="http://purl.org/dc/dcmitype/StillImage" />
        <dc:title></dc:title>
      </cc:Work>
    </rdf:RDF>
  </metadata>
  <g
     inkscape:label="Layer 1"
     inkscape:groupmode="layer"
     id="layer1"
     transform="translate(-28.076071,-89.768656)">
    <g
       aria-label="Zobrazit větší verzi"
       style="font-style:normal;font-variant:normal;font-weight:500;font-stretch:normal;font-size:4.23333311px;line-height:1.5;font-family:Lato;-inkscape-font-specification:'Lato Medium';letter-spacing:0px;word-spacing:0px;fill:#253746;fill-opacity:1;stroke:none;stroke-width:0.26458332"
       id="text817">
      <path
         d="m 30.391704,90.020536 q 0,0.0762 -0.04657,0.14605 l -1.678517,2.360083 h 1.69545 v 0.366184 h -2.286 v -0.1778 q 0,-0.03598 0.01058,-0.06773 0.0127,-0.03175 0.03175,-0.06138 l 1.68275,-2.366433 H 28.160738 V 89.85332 h 2.230966 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path967" />
      <path
         d="m 31.632402,90.708453 q 0.237066,0 0.427566,0.07832 0.192617,0.0762 0.325967,0.22225 0.135467,0.143933 0.207433,0.34925 0.07197,0.2032 0.07197,0.4572 0,0.253999 -0.07197,0.459316 -0.07197,0.205317 -0.207433,0.34925 -0.13335,0.143933 -0.325967,0.22225 -0.1905,0.0762 -0.427566,0.0762 -0.239184,0 -0.4318,-0.0762 -0.1905,-0.07832 -0.325967,-0.22225 -0.135467,-0.143933 -0.20955,-0.34925 -0.07197,-0.205317 -0.07197,-0.459316 0,-0.254 0.07197,-0.4572 0.07408,-0.205317 0.20955,-0.34925 0.135467,-0.14605 0.325967,-0.22225 0.192616,-0.07832 0.4318,-0.07832 z m 0,1.8923 q 0.3048,0 0.455083,-0.205317 0.150283,-0.205317 0.150283,-0.57785 0,-0.372533 -0.150283,-0.57785 -0.150283,-0.207433 -0.455083,-0.207433 -0.309034,0 -0.461434,0.207433 -0.150283,0.205317 -0.150283,0.57785 0,0.372533 0.150283,0.57785 0.1524,0.205317 0.461434,0.205317 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path969" />
      <path
         d="m 33.534689,92.363686 q 0.1016,0.13335 0.220134,0.186267 0.118533,0.05292 0.258233,0.05292 0.287866,0 0.442383,-0.205316 0.156633,-0.205317 0.156633,-0.620183 0,-0.383117 -0.137583,-0.560917 -0.137583,-0.179917 -0.389466,-0.179917 -0.1778,0 -0.309034,0.08043 -0.129116,0.08043 -0.2413,0.2286 z m 0,-1.325033 q 0.13335,-0.148167 0.302684,-0.239183 0.169333,-0.09102 0.385233,-0.09102 0.188383,0 0.338666,0.07408 0.1524,0.07197 0.258234,0.20955 0.105833,0.135467 0.162983,0.3302 0.05715,0.194734 0.05715,0.440267 0,0.26035 -0.06562,0.474133 -0.0635,0.213783 -0.18415,0.366183 -0.118533,0.1524 -0.289983,0.237067 -0.17145,0.08255 -0.385233,0.08255 -0.103717,0 -0.1905,-0.02117 -0.08678,-0.01905 -0.160867,-0.05715 -0.07197,-0.0381 -0.13335,-0.09313 -0.06138,-0.05503 -0.116416,-0.124883 l -0.01905,0.179916 q -0.01693,0.08678 -0.105834,0.08678 h -0.2667 v -3.1242 h 0.41275 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path971" />
      <path
         d="m 35.892656,91.15507 q 0.103717,-0.211667 0.249767,-0.332317 0.14605,-0.12065 0.351367,-0.12065 0.06985,0 0.131233,0.01693 0.0635,0.01482 0.110067,0.04657 l -0.02752,0.31115 q -0.01482,0.05715 -0.06985,0.05715 -0.02963,0 -0.0889,-0.01058 -0.05927,-0.0127 -0.127,-0.0127 -0.09948,0 -0.175683,0.02963 -0.0762,0.02752 -0.137584,0.08467 -0.05927,0.05503 -0.105833,0.137583 -0.04657,0.08043 -0.08678,0.18415 v 1.3462 H 35.50319 V 90.74232 h 0.237066 q 0.06773,0 0.09102,0.0254 0.0254,0.02328 0.03598,0.08467 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path973" />
      <path
         d="m 38.180243,91.938236 q -0.251883,0.0085 -0.427566,0.04022 -0.175684,0.02963 -0.28575,0.08043 -0.110067,0.0508 -0.15875,0.12065 -0.04868,0.06773 -0.04868,0.1524 0,0.08043 0.0254,0.1397 0.02752,0.05715 0.07197,0.09525 0.04657,0.03598 0.10795,0.05292 0.06138,0.01693 0.13335,0.01693 0.09525,0 0.173567,-0.01905 0.08043,-0.01905 0.150283,-0.05292 0.06985,-0.03598 0.13335,-0.08678 0.0635,-0.0508 0.124883,-0.116417 z m -1.210733,-0.89535 q 0.179917,-0.17145 0.389467,-0.256116 0.211666,-0.08467 0.46355,-0.08467 0.18415,0 0.325966,0.06138 0.141817,0.05927 0.239184,0.167217 0.09737,0.10795 0.14605,0.258233 0.0508,0.150284 0.0508,0.332317 v 1.3716 h -0.18415 q -0.06138,0 -0.09313,-0.01905 -0.03175,-0.02117 -0.0508,-0.0762 l -0.04445,-0.188384 q -0.08255,0.0762 -0.162983,0.135467 -0.08043,0.05715 -0.169333,0.09948 -0.08678,0.04022 -0.186267,0.06138 -0.09948,0.02117 -0.220133,0.02117 -0.127,0 -0.239184,-0.03387 -0.110066,-0.03598 -0.192616,-0.10795 -0.08255,-0.07197 -0.131234,-0.179917 -0.04657,-0.10795 -0.04657,-0.251883 0,-0.127 0.06773,-0.243417 0.06985,-0.118533 0.224367,-0.211666 0.156633,-0.09313 0.4064,-0.1524 0.251883,-0.05927 0.618066,-0.06773 v -0.156633 q 0,-0.243417 -0.103716,-0.364067 -0.103717,-0.12065 -0.3048,-0.12065 -0.135467,0 -0.2286,0.03387 -0.09102,0.03387 -0.15875,0.0762 -0.06562,0.04022 -0.116417,0.07408 -0.04868,0.03387 -0.1016,0.03387 -0.04233,0 -0.07408,-0.02328 -0.02963,-0.02328 -0.04868,-0.05503 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path975" />
      <path
         d="m 40.63981,90.915886 q 0,0.04445 -0.01693,0.08678 -0.01482,0.04233 -0.04022,0.07197 l -1.128183,1.494367 h 1.147233 v 0.32385 h -1.63195 v -0.173567 q 0,-0.02963 0.01482,-0.06985 0.01482,-0.04233 0.04233,-0.07832 l 1.134533,-1.504949 h -1.126066 v -0.32385 h 1.604433 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path977" />
      <path
         d="m 41.491239,90.74232 v 2.150533 h -0.41275 V 90.74232 Z m 0.07832,-0.664634 q 0,0.05715 -0.02328,0.110067 -0.02328,0.0508 -0.0635,0.09102 -0.0381,0.0381 -0.09102,0.06138 -0.05292,0.02117 -0.110067,0.02117 -0.05715,0 -0.10795,-0.02117 -0.0508,-0.02328 -0.09102,-0.06138 -0.0381,-0.04022 -0.06138,-0.09102 -0.02117,-0.05292 -0.02117,-0.110067 0,-0.05927 0.02117,-0.110066 0.02328,-0.05292 0.06138,-0.09102 0.04022,-0.04022 0.09102,-0.06138 0.0508,-0.02328 0.10795,-0.02328 0.05715,0 0.110067,0.02328 0.05292,0.02117 0.09102,0.06138 0.04022,0.0381 0.0635,0.09102 0.02328,0.0508 0.02328,0.110066 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path979" />
      <path
         d="m 42.766068,92.926719 q -0.26035,0 -0.402167,-0.14605 -0.1397,-0.14605 -0.1397,-0.416983 v -1.286933 h -0.249767 q -0.03598,0 -0.06138,-0.02117 -0.02328,-0.02328 -0.02328,-0.06773 v -0.167217 l 0.34925,-0.04868 0.09313,-0.64135 q 0.0085,-0.03598 0.03175,-0.05503 0.0254,-0.02117 0.0635,-0.02117 h 0.20955 v 0.721783 h 0.6096 v 0.300567 h -0.6096 v 1.259416 q 0,0.127 0.06138,0.1905 0.0635,0.06138 0.160867,0.06138 0.05715,0 0.09737,-0.01482 0.04233,-0.01482 0.07197,-0.03175 0.02963,-0.01905 0.0508,-0.03387 0.02117,-0.01482 0.0381,-0.01482 0.02117,0 0.03175,0.01058 0.0127,0.0085 0.0254,0.02963 l 0.122767,0.198967 q -0.1016,0.09313 -0.2413,0.143933 -0.1397,0.0508 -0.289983,0.0508 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path981" />
      <path
         d="m 46.456873,90.74232 -0.872067,2.150533 H 45.212273 L 44.340206,90.74232 h 0.340784 q 0.04868,0 0.08043,0.02328 0.03175,0.02328 0.04233,0.05927 l 0.51435,1.320799 q 0.02752,0.08255 0.04657,0.1651 0.02117,0.08043 0.0381,0.160867 0.01693,-0.08043 0.0381,-0.160867 0.02117,-0.08043 0.0508,-0.1651 l 0.5207,-1.320799 q 0.0127,-0.03598 0.04445,-0.05927 0.03175,-0.02328 0.0762,-0.02328 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path983" />
      <path
         d="m 48.15596,91.578403 q 0,-0.122767 -0.03598,-0.226483 -0.03387,-0.103717 -0.1016,-0.179917 -0.06773,-0.0762 -0.1651,-0.118533 -0.09737,-0.04233 -0.224366,-0.04233 -0.26035,0 -0.410634,0.150284 -0.148166,0.150283 -0.188383,0.416983 z m 0.340783,1.007533 q -0.0762,0.0889 -0.175683,0.154517 -0.09948,0.0635 -0.211667,0.103716 -0.112183,0.04022 -0.232833,0.05927 -0.118534,0.01905 -0.23495,0.01905 -0.22225,0 -0.41275,-0.07408 -0.188384,-0.0762 -0.328084,-0.220134 -0.137583,-0.14605 -0.2159,-0.359833 -0.0762,-0.2159 -0.0762,-0.4953 0,-0.224366 0.06985,-0.416983 0.06985,-0.194733 0.198967,-0.338667 0.131233,-0.143933 0.319617,-0.226483 0.188383,-0.08255 0.423333,-0.08255 0.19685,0 0.36195,0.06562 0.167217,0.0635 0.287867,0.186266 0.12065,0.122767 0.188383,0.302684 0.06985,0.179916 0.06985,0.410633 0,0.09525 -0.02117,0.129117 -0.02117,0.03175 -0.07832,0.03175 h -1.4097 q 0.0064,0.192616 0.05503,0.336549 0.04868,0.141817 0.13335,0.237067 0.08678,0.09525 0.205317,0.141817 0.118533,0.04657 0.264583,0.04657 0.137583,0 0.237067,-0.03175 0.1016,-0.03175 0.173566,-0.06773 0.07408,-0.0381 0.122767,-0.06985 0.0508,-0.03175 0.0889,-0.03175 0.0508,0 0.07832,0.0381 z m -0.198967,-2.732616 -0.47625,0.56515 h -0.385233 l -0.47625,-0.56515 h 0.287867 q 0.0254,0 0.04868,0.01058 0.0254,0.0085 0.04022,0.02117 l 0.258233,0.275166 q 0.01905,0.01905 0.0381,0.04445 0.01905,-0.0254 0.0381,-0.04445 l 0.26035,-0.275166 q 0.01482,-0.01058 0.0381,-0.02117 0.0254,-0.01058 0.0508,-0.01058 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path985" />
      <path
         d="m 49.628698,92.926719 q -0.26035,0 -0.402166,-0.14605 -0.1397,-0.14605 -0.1397,-0.416983 v -1.286933 h -0.249767 q -0.03598,0 -0.06138,-0.02117 -0.02328,-0.02328 -0.02328,-0.06773 v -0.167217 l 0.34925,-0.04868 0.09313,-0.64135 q 0.0085,-0.03598 0.03175,-0.05503 0.0254,-0.02117 0.0635,-0.02117 h 0.20955 v 0.721783 h 0.6096 v 0.300567 h -0.6096 v 1.259416 q 0,0.127 0.06138,0.1905 0.0635,0.06138 0.160867,0.06138 0.05715,0 0.09737,-0.01482 0.04233,-0.01482 0.07197,-0.03175 0.02963,-0.01905 0.0508,-0.03387 0.02117,-0.01482 0.0381,-0.01482 0.02117,0 0.03175,0.01058 0.0127,0.0085 0.0254,0.02963 l 0.122767,0.198967 q -0.1016,0.09313 -0.2413,0.143933 -0.1397,0.0508 -0.289984,0.0508 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path987" />
      <path
         d="m 51.753103,91.112736 q -0.01693,0.02752 -0.03598,0.04022 -0.01905,0.01058 -0.04868,0.01058 -0.03387,0 -0.0762,-0.02328 -0.04022,-0.02328 -0.09948,-0.0508 -0.05715,-0.02752 -0.135467,-0.0508 -0.07832,-0.02328 -0.186267,-0.02328 -0.0889,0 -0.162983,0.02328 -0.07197,0.02117 -0.122766,0.06138 -0.0508,0.0381 -0.07832,0.09313 -0.02752,0.05292 -0.02752,0.1143 0,0.08043 0.04657,0.13335 0.04868,0.05292 0.124883,0.09102 0.07832,0.0381 0.175683,0.06985 0.09948,0.02963 0.201084,0.0635 0.103716,0.03387 0.201083,0.07832 0.09948,0.04233 0.175683,0.10795 0.07832,0.0635 0.124884,0.154516 0.04868,0.09102 0.04868,0.22225 0,0.150284 -0.05503,0.2794 -0.05292,0.127 -0.15875,0.220134 -0.103717,0.09313 -0.258234,0.14605 -0.154516,0.05292 -0.353483,0.05292 -0.22225,0 -0.410633,-0.07408 -0.188383,-0.07408 -0.315383,-0.188383 l 0.09737,-0.15875 q 0.01693,-0.02963 0.04233,-0.04445 0.0254,-0.01693 0.06773,-0.01693 0.04022,0 0.08255,0.02963 0.04233,0.02963 0.1016,0.06562 0.05927,0.03387 0.143933,0.0635 0.08467,0.02752 0.211667,0.02752 0.105833,0 0.18415,-0.0254 0.07832,-0.02752 0.129116,-0.07197 0.05292,-0.04657 0.07832,-0.105833 0.0254,-0.05927 0.0254,-0.124883 0,-0.08467 -0.04868,-0.1397 -0.04657,-0.05715 -0.124884,-0.09737 -0.0762,-0.04022 -0.175683,-0.06985 -0.09948,-0.02963 -0.2032,-0.0635 -0.103716,-0.03387 -0.2032,-0.07832 -0.09948,-0.04445 -0.1778,-0.112184 -0.0762,-0.06773 -0.124883,-0.1651 -0.04657,-0.09737 -0.04657,-0.237066 0,-0.124884 0.0508,-0.239184 0.05292,-0.1143 0.150284,-0.201083 0.09948,-0.08678 0.243416,-0.137583 0.14605,-0.05292 0.332317,-0.05292 0.213783,0 0.385233,0.06773 0.173567,0.06773 0.296333,0.186267 z m 0.0635,-1.259416 -0.47625,0.56515 H 50.955119 L 50.47887,89.85332 h 0.287866 q 0.0254,0 0.04868,0.01058 0.0254,0.0085 0.04022,0.02117 l 0.258233,0.275166 q 0.01905,0.01905 0.0381,0.04445 0.01905,-0.0254 0.0381,-0.04445 l 0.26035,-0.275166 q 0.01482,-0.01058 0.0381,-0.02117 0.0254,-0.01058 0.0508,-0.01058 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path989" />
      <path
         d="m 52.754683,90.74232 v 2.150533 H 52.339816 V 90.74232 Z m 0.448733,-0.922867 -0.50165,0.5461 q -0.03175,0.03598 -0.06138,0.0508 -0.02963,0.0127 -0.07832,0.0127 h -0.249767 l 0.313267,-0.512233 q 0.02963,-0.04868 0.0635,-0.07197 0.03598,-0.0254 0.110067,-0.0254 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path991" />
      <path
         d="m 56.188578,90.74232 -0.872067,2.150533 H 54.943978 L 54.071911,90.74232 h 0.340783 q 0.04868,0 0.08043,0.02328 0.03175,0.02328 0.04233,0.05927 l 0.51435,1.320799 q 0.02752,0.08255 0.04657,0.1651 0.02117,0.08043 0.0381,0.160867 0.01693,-0.08043 0.0381,-0.160867 0.02117,-0.08043 0.0508,-0.1651 l 0.5207,-1.320799 q 0.0127,-0.03598 0.04445,-0.05927 0.03175,-0.02328 0.0762,-0.02328 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path993" />
      <path
         d="m 57.887666,91.578403 q 0,-0.122767 -0.03598,-0.226483 -0.03387,-0.103717 -0.1016,-0.179917 -0.06773,-0.0762 -0.1651,-0.118533 -0.09737,-0.04233 -0.224367,-0.04233 -0.26035,0 -0.410633,0.150284 -0.148167,0.150283 -0.188383,0.416983 z m 0.340784,1.007533 q -0.0762,0.0889 -0.175684,0.154517 -0.09948,0.0635 -0.211666,0.103716 -0.112184,0.04022 -0.232834,0.05927 -0.118533,0.01905 -0.23495,0.01905 -0.22225,0 -0.41275,-0.07408 -0.188383,-0.0762 -0.328083,-0.220134 -0.137583,-0.14605 -0.2159,-0.359833 -0.0762,-0.2159 -0.0762,-0.4953 0,-0.224366 0.06985,-0.416983 0.06985,-0.194733 0.198967,-0.338667 0.131233,-0.143933 0.319616,-0.226483 0.188384,-0.08255 0.423334,-0.08255 0.19685,0 0.36195,0.06562 0.167216,0.0635 0.287866,0.186266 0.12065,0.122767 0.188384,0.302684 0.06985,0.179916 0.06985,0.410633 0,0.09525 -0.02117,0.129117 -0.02117,0.03175 -0.07832,0.03175 h -1.4097 q 0.0063,0.192616 0.05503,0.336549 0.04868,0.141817 0.13335,0.237067 0.08678,0.09525 0.205316,0.141817 0.118534,0.04657 0.264584,0.04657 0.137583,0 0.237066,-0.03175 0.1016,-0.03175 0.173567,-0.06773 0.07408,-0.0381 0.122767,-0.06985 0.0508,-0.03175 0.0889,-0.03175 0.0508,0 0.07832,0.0381 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path995" />
      <path
         d="m 59.093306,91.15507 q 0.103717,-0.211667 0.249767,-0.332317 0.14605,-0.12065 0.351367,-0.12065 0.06985,0 0.131233,0.01693 0.0635,0.01482 0.110067,0.04657 l -0.02752,0.31115 q -0.01482,0.05715 -0.06985,0.05715 -0.02963,0 -0.0889,-0.01058 -0.05927,-0.0127 -0.127,-0.0127 -0.09948,0 -0.175683,0.02963 -0.0762,0.02752 -0.137584,0.08467 -0.05927,0.05503 -0.105833,0.137583 -0.04657,0.08043 -0.08678,0.18415 v 1.3462 H 58.70384 V 90.74232 h 0.237066 q 0.06773,0 0.09102,0.0254 0.0254,0.02328 0.03598,0.08467 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path997" />
      <path
         d="m 61.756866,90.915886 q 0,0.04445 -0.01693,0.08678 -0.01482,0.04233 -0.04022,0.07197 l -1.128183,1.494367 h 1.147233 v 0.32385 h -1.63195 v -0.173567 q 0,-0.02963 0.01482,-0.06985 0.01482,-0.04233 0.04233,-0.07832 l 1.134533,-1.504949 h -1.126066 v -0.32385 h 1.604433 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path999" />
      <path
         d="m 62.608296,90.74232 v 2.150533 h -0.41275 V 90.74232 Z m 0.07832,-0.664634 q 0,0.05715 -0.02328,0.110067 -0.02328,0.0508 -0.0635,0.09102 -0.0381,0.0381 -0.09102,0.06138 -0.05292,0.02117 -0.110067,0.02117 -0.05715,0 -0.10795,-0.02117 -0.0508,-0.02328 -0.09102,-0.06138 -0.0381,-0.04022 -0.06138,-0.09102 -0.02117,-0.05292 -0.02117,-0.110067 0,-0.05927 0.02117,-0.110066 0.02328,-0.05292 0.06138,-0.09102 0.04022,-0.04022 0.09102,-0.06138 0.0508,-0.02328 0.10795,-0.02328 0.05715,0 0.110067,0.02328 0.05292,0.02117 0.09102,0.06138 0.04022,0.0381 0.0635,0.09102 0.02328,0.0508 0.02328,0.110066 z"
         style="fill:#253746;fill-opacity:1;stroke-width:0.26458332"
         id="path1001" />
    </g>
  </g>
</svg>
`;
  }
}

lumeer_public_view_fce();
