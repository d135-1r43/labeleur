package net.herhoffer.labeleur.account;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import io.quarkus.security.ForbiddenException;
import io.quarkus.security.identity.SecurityIdentity;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
import org.jboss.resteasy.reactive.RestPath;

/**
 * The signed-in person's API keys. Only a browser session manages them: a key
 * cannot make more keys or revoke others.
 */
@Path("/settings/api-keys")
@Tag(name = "Settings")
public class ApiKeyResource
{
	public record Key(UUID id, String name, String prefix, Instant createdAt, Instant lastUsedAt)
	{
		static Key of(ApiKey k)
		{
			return new Key(k.id, k.name, k.prefix, k.createdAt, k.lastUsedAt);
		}
	}

	public record NewKey(@NotBlank @Size(max = 80) String name)
	{
	}

	/** A key just made, with its secret: the only time it is shown. */
	public record CreatedKey(UUID id, String name, String prefix, Instant createdAt, String key)
	{
	}

	private final ApiKeys keys;
	private final CurrentUser user;
	private final SecurityIdentity identity;

	ApiKeyResource(ApiKeys keys, CurrentUser user, SecurityIdentity identity)
	{
		this.keys = keys;
		this.user = user;
		this.identity = identity;
	}

	@GET
	@Operation(summary = "The signed-in person's API keys, oldest first; never the keys themselves")
	public List<Key> all()
	{
		return keys.of(subject()).stream().map(Key::of).toList();
	}

	@POST
	@Operation(summary = "Make an API key; the answer is the only time the key is shown")
	public CreatedKey create(@Valid @NotNull NewKey body)
	{
		ApiKeys.Created c = keys.create(subject(), body.name().strip());
		return new CreatedKey(c.key().id, c.key().name, c.key().prefix, c.key().createdAt, c.secret());
	}

	@DELETE
	@Path("/{id}")
	@Operation(summary = "Revoke an API key; requests with it fail from now on")
	public void revoke(@RestPath UUID id)
	{
		if (!keys.revoke(subject(), id)) throw new NotFoundException("No API key " + id);
	}

	private String subject()
	{
		if (identity.getAttribute(ApiKeyAuthentication.KEY_ATTRIBUTE) != null) throw new ForbiddenException("API keys are managed in the app, not with a key");
		return user.subject();
	}
}
