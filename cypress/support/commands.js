import {SessionType} from '../../src/app/auth/common/session-type';
import './commands/rest.commands.js';
import './commands/visit.commands.js';

const auth0Url = () => `https://${Cypress.env('auth0Domain')}`;

// Auth0 always asks for consent when redirect_uri is localhost, so the login flow is done via HTTP requests
// and the consent screen is accepted when shown. Yields the authorization code.
// The redirect URI must match the one configured in the engine (authRedirectUri env can override it).
Cypress.Commands.add('requestAuthorizationCode', () => {
  const redirectUri = Cypress.env('authRedirectUri') || Cypress.config('baseUrl') + '/auth';

  return cy
    .request({
      method: 'POST',
      url: `${auth0Url()}/co/authenticate`,
      headers: {Origin: new URL(redirectUri).origin},
      body: {
        client_id: Cypress.env('auth0ClientId'),
        username: Cypress.env('username'),
        password: Cypress.env('password'),
        credential_type: 'password',
      },
    })
    .then(response =>
      cy.request({
        url: `${auth0Url()}/authorize`,
        qs: {
          client_id: Cypress.env('auth0ClientId'),
          response_type: 'code',
          redirect_uri: redirectUri,
          // offline_access: the engine keeps the login session by the refresh token
          scope: 'openid profile email offline_access',
          audience: Cypress.env('engineServer'),
          login_ticket: response.body.login_ticket,
          state: String(Date.now()),
        },
        followRedirect: false,
      })
    )
    .then(response => acceptConsentIfShown(response.headers.location))
    .then(location => {
      const code = new URL(location, auth0Url()).searchParams.get('code');
      expect(code || '', 'authorization code').not.to.be.empty;
      return code;
    });
});

function acceptConsentIfShown(location) {
  if (!location?.includes('/u/consent')) {
    return cy.wrap(location);
  }

  const consentUrl = new URL(location, auth0Url()).toString();
  return cy
    .request(consentUrl)
    .then(page => {
      const document = new DOMParser().parseFromString(page.body, 'text/html');
      const body = {action: 'accept'};
      document.querySelectorAll('form input[type=hidden]').forEach(input => (body[input.name] = input.value));
      return cy.request({method: 'POST', url: consentUrl, form: true, body, followRedirect: false});
    })
    .then(response => followAuth0Redirects(response.headers.location));
}

function followAuth0Redirects(location, remaining = 5) {
  const url = new URL(location, auth0Url());
  if (url.origin !== auth0Url() || remaining < 1) {
    return cy.wrap(location);
  }
  return cy
    .request({url: url.toString(), followRedirect: false})
    .then(response => followAuth0Redirects(response.headers.location, remaining - 1));
}

// Signs in the way the application does: the engine exchanges the code, keeps the refresh token in its HttpOnly
// cookie and returns only the access token. Nothing is put into script-readable cookies; the application finds
// the login session by the cookie when it starts. Yields whether a new login was made (and not a cached one).
Cypress.Commands.add('login', () => {
  let loggedInNow = false;

  cy.session(
    'lumeer-login',
    () => {
      loggedInNow = true;
      // we will skip session type screen
      cy.setCookie('auth_session_handling', SessionType.NeverAsk);
      cy.requestAuthorizationCode().then(code => exchangeCode(code));
    },
    {
      // the cached cookie is the one of the login; when the engine no longer takes it (the refresh token was
      // rotated meanwhile), the login is made again. It also yields the access token for the REST commands.
      validate: () =>
        authRequest('refresh', {}, false).then(response => {
          expect(response.status, 'refresh of the login session').to.eq(200);
          rememberAccessToken(response);
        }),
    }
  );

  return cy.wrap(null, {log: false}).then(() => loggedInNow);
});

function authRequest(endpoint, body, failOnStatusCode = true) {
  return cy.request({
    failOnStatusCode,
    method: 'POST',
    url: `${Cypress.env('engineUrl')}rest/auth/${endpoint}`,
    // the header marks the cookie-based shape of the call, the origin must be on the allow-list of the engine
    headers: {'X-Lumeer-Auth': '1', Origin: new URL(Cypress.config('baseUrl')).origin},
    body,
  });
}

function rememberAccessToken(response) {
  const {accessToken} = response.body;
  expect(accessToken || '', 'access token').not.to.be.empty;
  expect(response.body.refreshToken, 'refresh token in the response').to.be.undefined;
  Cypress.env('authAccessToken', accessToken);
  return accessToken;
}

function exchangeCode(code) {
  return authRequest('exchange-code', {code}).then(response => {
    const accessToken = rememberAccessToken(response);

    // the first authenticated request initializes a new user (incl. demo workspace) on the engine,
    // it has to be a read like in the app, otherwise a following user update could overwrite it
    cy.request({
      url: `${Cypress.env('engineUrl')}rest/users/current`,
      auth: {bearer: accessToken},
    });
  });
}

Cypress.Commands.add('loginAndDismissAgreement', () => {
  cy.login().then(loggedInNow => {
    if (loggedInNow) {
      cy.dismissAgreement();
      cy.dismissOnboardingVideo();
    }
  });
});

Cypress.Commands.add('dismissAgreement', () => {
  // make sure to pass license agreement
  cy.patchCurrentUser({
    agreement: true,
    newsletter: true,
  });
});

Cypress.Commands.add('dismissOnboardingVideo', () => {
  // make sure to dismiss initial onboarding video
  cy.setOnboarding({
    videoShowed: true,
  });
});

Cypress.Commands.add('dismissAppTour', () => {
  cy.patchCurrentUser({
    wizardDismissed: true,
  });
});

Cypress.Commands.add('waitForModalShown', () => {
  cy.get('modal-container').should('be.visible');
});

Cypress.Commands.add('waitForModalHidden', () => {
  cy.get('modal-container').should('not.exist');
});
