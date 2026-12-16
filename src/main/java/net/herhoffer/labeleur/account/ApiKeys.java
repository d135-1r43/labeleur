package net.herhoffer.labeleur.account;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import io.quarkus.hibernate.orm.panache.PanacheRepositoryBase;
import io.quarkus.panache.common.Sort;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;

/**
 * Makes, finds and revokes API keys. A key is {@code lbl_} and 32 random bytes;
 * with that much entropy a plain SHA-256 is enough to store it, and lets a
 * request find its key with one indexed lookup.
 */
@ApplicationScoped
public class ApiKeys implements PanacheRepositoryBase<ApiKey, UUID>
{
	public static final String PREFIX = "lbl_";
	private static final int KEY_BYTES = 32;
	private static final int SHOWN_CHARS = PREFIX.length() + 8;
	/** Writing the last use on every request would turn reads into writes. */
	private static final Duration LAST_USED_RESOLUTION = Duration.ofMinutes(1);

	private final SecureRandom random = new SecureRandom();

	/** A new key and, only this once, its secret. */
	public record Created(ApiKey key, String secret)
	{
	}

	@Transactional
	public Created create(String subject, String name)
	{
		byte[] bytes = new byte[KEY_BYTES];
		random.nextBytes(bytes);
		String secret = PREFIX + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
		ApiKey k = new ApiKey();
		k.id = UUID.randomUUID();
		k.subject = subject;
		k.name = name;
		k.prefix = secret.substring(0, SHOWN_CHARS);
		k.hash = hash(secret);
		k.createdAt = Instant.now();
		persist(k);
		return new Created(k, secret);
	}

	public List<ApiKey> of(String subject)
	{
		return list("subject", Sort.by("createdAt"), subject);
	}

	@Transactional
	public boolean revoke(String subject, UUID id)
	{
		return delete("id = ?1 and subject = ?2", id, subject) > 0;
	}

	/** The key a request carries, noting that it was used. */
	@Transactional
	public Optional<ApiKey> use(String secret)
	{
		if (!secret.startsWith(PREFIX)) return Optional.empty();
		Optional<ApiKey> key = find("hash", hash(secret)).firstResultOptional();
		key.ifPresent(k -> {
			Instant now = Instant.now();
			if (k.lastUsedAt == null || k.lastUsedAt.isBefore(now.minus(LAST_USED_RESOLUTION))) k.lastUsedAt = now;
		});
		return key;
	}

	static String hash(String secret)
	{
		try
		{
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(secret.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException e)
		{
			throw new IllegalStateException(e);
		}
	}
}
