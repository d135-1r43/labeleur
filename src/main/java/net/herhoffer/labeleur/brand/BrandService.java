package net.herhoffer.labeleur.brand;

import java.time.Instant;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.core.Response.Status;
import net.herhoffer.labeleur.account.CurrentUser;
import net.herhoffer.labeleur.account.OwnedKey;
import net.herhoffer.labeleur.account.ProfileRepository;
import net.herhoffer.labeleur.records.RecordCollections;

import static net.herhoffer.labeleur.ValidationErrors.problem;

/** The brand identities of the account the signed-in user works on. */
@ApplicationScoped
public class BrandService
{
	public record AddressView(@Size(max = 300) String company, @Size(max = 300) String street, @Size(max = 40) String houseNumber, @Size(max = 40) String postalCode, @Size(max = 200) String city, @Size(max = 100) String region, @NotNull @Pattern(regexp = "[A-Z]{2}") String country)
	{
	}

	/** What a client may change about a brand. */
	public record BrandEdit(@NotNull @Size(max = 300) String name, @NotNull @Valid AddressView address)
	{
	}

	/**
	 * {@code logoUpdatedAt} is absent without a logo; {@code default} marks the
	 * brand new records get.
	 */
	public record BrandView(String id, String name, AddressView address, Instant logoUpdatedAt, @JsonProperty("default") boolean isDefault)
	{
	}

	private final BrandRepository brands;
	private final ProfileRepository profiles;
	private final RecordCollections collections;
	private final CurrentUser user;

	BrandService(BrandRepository brands, ProfileRepository profiles, RecordCollections collections, CurrentUser user)
	{
		this.brands = brands;
		this.profiles = profiles;
		this.collections = collections;
		this.user = user;
	}

	public List<BrandView> list()
	{
		return brands.of(user.ownerId()).stream().map(this::view).toList();
	}

	public Brand get(String id)
	{
		Brand b = brands.findById(new OwnedKey(user.ownerId(), id));
		if (b == null) throw new NotFoundException("No brand identity " + id);
		return b;
	}

	/** Create a brand, or change its name and address; the logo stays. */
	@Transactional
	public BrandView put(String id, BrandEdit edit)
	{
		String owner = user.ownerId();
		Brand b = brands.findById(new OwnedKey(owner, id));
		if (b == null)
		{
			b = new Brand();
			b.userId = owner;
			b.id = id;
			b.createdAt = Instant.now();
			brands.persist(b);
		}
		b.name = edit.name().strip();
		var a = edit.address();
		b.company = blankToNull(a.company());
		b.street = blankToNull(a.street());
		b.houseNumber = blankToNull(a.houseNumber());
		b.postalCode = blankToNull(a.postalCode());
		b.city = blankToNull(a.city());
		b.region = blankToNull(a.region());
		b.country = a.country();
		return view(b);
	}

	/** Set the logo, or remove it with {@code null}. */
	@Transactional
	public BrandView setLogo(String id, byte[] image, String type)
	{
		Brand b = get(id);
		b.logo = image;
		b.logoType = image == null ? null : type;
		b.logoUpdatedAt = image == null ? null : Instant.now();
		return view(b);
	}

	/** Give new records this brand from now on. */
	@Transactional
	public BrandView makeDefault(String id)
	{
		Brand b = get(id);
		profiles.findById(b.userId).defaultBrandId = id;
		return view(b);
	}

	/**
	 * Remove a brand; its records go to the default one. The default itself
	 * stays, so every record always has a brand to go to.
	 */
	@Transactional
	public void delete(String id)
	{
		Brand b = get(id);
		String fallback = profiles.findById(b.userId).defaultBrandId;
		if (id.equals(fallback)) throw problem(Status.CONFLICT, "This is the default brand identity. Make another one the default first.");
		for (var c : collections.all())
			c.changeBrand(b.userId, id, fallback);
		brands.delete(b);
	}

	private BrandView view(Brand b)
	{
		boolean isDefault = b.id.equals(profiles.findById(b.userId).defaultBrandId);
		return new BrandView(b.id, b.name, new AddressView(b.company, b.street, b.houseNumber, b.postalCode, b.city, b.region, b.country), b.logoUpdatedAt, isDefault);
	}

	private static String blankToNull(String s)
	{
		return s == null || s.isBlank() ? null : s.strip();
	}
}
