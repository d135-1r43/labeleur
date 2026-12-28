package net.herhoffer.labeleur.brand;

import java.time.Instant;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import net.herhoffer.labeleur.account.OwnedKey;

/**
 * A brand identity: who a label prints as. The return address on address
 * labels, the ownership line and logo on asset tags, the owner and logo on case
 * labels. An account has any number of them; every record is assigned one.
 */
@Entity
@IdClass(OwnedKey.class)
public class Brand extends PanacheEntityBase
{
	/** The id of the brand every account starts with. */
	public static final String FIRST_ID = "main";

	@Id
	public String userId;

	/** Chosen by the client, like a record's. */
	@Id
	public String id;

	/** Keeps the list in the order brands were added. */
	public Instant createdAt;

	public String name = "";
	public String company;
	public String street;
	public String houseNumber;
	public String postalCode;
	public String city;
	public String region;
	public String country = "DE";

	/** Any image the browser can draw. */
	public byte[] logo;
	public String logoType;
	public Instant logoUpdatedAt;
}
