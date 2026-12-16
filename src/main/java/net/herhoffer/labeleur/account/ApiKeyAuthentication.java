package net.herhoffer.labeleur.account;

import java.util.Set;

import io.quarkus.security.AuthenticationFailedException;
import io.quarkus.security.identity.AuthenticationRequestContext;
import io.quarkus.security.identity.IdentityProvider;
import io.quarkus.security.identity.IdentityProviderManager;
import io.quarkus.security.identity.SecurityIdentity;
import io.quarkus.security.identity.request.BaseAuthenticationRequest;
import io.quarkus.security.runtime.QuarkusPrincipal;
import io.quarkus.security.runtime.QuarkusSecurityIdentity;
import io.quarkus.vertx.http.runtime.security.ChallengeData;
import io.quarkus.vertx.http.runtime.security.HttpAuthenticationMechanism;
import io.quarkus.vertx.http.runtime.security.HttpSecurityUtils;
import io.smallrye.mutiny.Uni;
import io.vertx.ext.web.RoutingContext;
import jakarta.enterprise.context.ApplicationScoped;

/**
 * Signs a request in with a personal API key: {@code Authorization: Bearer
 * lbl_…} on /api and /mcp. It runs before OIDC and leaves every other request
 * to it, so the browser session and MCP sign-in work as before. A request with
 * a key that is not valid gets a plain 401, never a redirect to Keycloak.
 */
@ApplicationScoped
public class ApiKeyAuthentication implements HttpAuthenticationMechanism
{
	/** Set on identities signed in by key; such requests cannot manage keys. */
	public static final String KEY_ATTRIBUTE = "labeleur.api-key";
	private static final String BEARER = "Bearer ";

	static final class Request extends BaseAuthenticationRequest
	{
		final String secret;

		Request(String secret)
		{
			this.secret = secret;
		}
	}

	@Override
	public Uni<SecurityIdentity> authenticate(RoutingContext context, IdentityProviderManager identities)
	{
		String secret = secret(context);
		if (secret == null) return Uni.createFrom().nullItem();
		return identities.authenticate(HttpSecurityUtils.setRoutingContextAttribute(new Request(secret), context));
	}

	@Override
	public Uni<ChallengeData> getChallenge(RoutingContext context)
	{
		if (secret(context) == null) return Uni.createFrom().nullItem();
		return Uni.createFrom().item(new ChallengeData(401, "WWW-Authenticate", "Bearer error=\"invalid_token\""));
	}

	@Override
	public Set<Class<? extends io.quarkus.security.identity.request.AuthenticationRequest>> getCredentialTypes()
	{
		return Set.of(Request.class);
	}

	/** Ahead of OIDC (1000 and up), which would take the key for a JWT. */
	@Override
	public int getPriority()
	{
		return 2000;
	}

	private static String secret(RoutingContext context)
	{
		String header = context.request().getHeader("Authorization");
		if (header == null || !header.regionMatches(true, 0, BEARER, 0, BEARER.length())) return null;
		String token = header.substring(BEARER.length()).trim();
		return token.startsWith(ApiKeys.PREFIX) ? token : null;
	}

	@ApplicationScoped
	static class Provider implements IdentityProvider<Request>
	{
		private final ApiKeys keys;

		Provider(ApiKeys keys)
		{
			this.keys = keys;
		}

		@Override
		public Class<Request> getRequestType()
		{
			return Request.class;
		}

		@Override
		public Uni<SecurityIdentity> authenticate(Request request, AuthenticationRequestContext context)
		{
			return context.runBlocking(() -> keys.use(request.secret)
				.map(k -> (SecurityIdentity)QuarkusSecurityIdentity.builder()
					.setPrincipal(new QuarkusPrincipal(k.subject))
					.addAttribute(KEY_ATTRIBUTE, k.id.toString())
					.build())
				.orElseThrow(() -> new AuthenticationFailedException("Unknown API key")));
		}
	}
}
