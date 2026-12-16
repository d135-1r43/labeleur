package net.herhoffer.labeleur.account;

import java.time.Instant;
import java.util.UUID;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * A personal API key. It belongs to the person (their subject), not to the
 * organisation: requests made with it see what that person sees, and leaving an
 * organisation takes the key's access along.
 */
@Entity
@Table(name = "api_key")
public class ApiKey extends PanacheEntityBase
{
	@Id
	public UUID id;

	public String subject;

	/** What the key is for, as its owner named it: "oc2 bridge". */
	public String name;

	/** The first characters of the key, so its owner can tell keys apart. */
	public String prefix;

	/** SHA-256 of the key, hex. The key itself is never stored. */
	public String hash;

	public Instant createdAt;

	public Instant lastUsedAt;
}
