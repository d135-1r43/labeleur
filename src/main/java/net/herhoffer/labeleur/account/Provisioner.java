package net.herhoffer.labeleur.account;

import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

import io.quarkus.logging.Log;
import io.quarkus.narayana.jta.QuarkusTransaction;
import jakarta.enterprise.context.ApplicationScoped;
import net.herhoffer.labeleur.brand.Brand;
import net.herhoffer.labeleur.brand.BrandRepository;
import net.herhoffer.labeleur.organisation.Organisation;
import net.herhoffer.labeleur.records.RecordCollections;
import net.herhoffer.labeleur.seed.SeedData;
import net.herhoffer.labeleur.settings.EntitySettings;
import net.herhoffer.labeleur.settings.EntitySettingsRepository;

/**
 * Gives a new user the sample organisation: brand identities, entity settings
 * and records, so the first screen already has labels on it.
 */
@ApplicationScoped
public class Provisioner
{
	private final Set<String> ready = ConcurrentHashMap.newKeySet();
	private final Map<String, Object> locks = new ConcurrentHashMap<>();

	private final ProfileRepository profiles;
	private final BrandRepository brands;
	private final EntitySettingsRepository settings;
	private final RecordCollections collections;
	private final SeedData seed;
	private final Organisation sample;

	Provisioner(ProfileRepository profiles, BrandRepository brands, EntitySettingsRepository settings, RecordCollections collections, SeedData seed, Organisation sample)
	{
		this.profiles = profiles;
		this.brands = brands;
		this.settings = settings;
		this.collections = collections;
		this.seed = seed;
		this.sample = sample;
	}

	/**
	 * Idempotent and safe under concurrent first requests; commits before it
	 * returns, so the caller's transaction sees the data.
	 */
	public void ensure(String owner)
	{
		if (ready.contains(owner)) return;
		synchronized (locks.computeIfAbsent(owner, k -> new Object()))
		{
			if (ready.contains(owner)) return;
			QuarkusTransaction.requiringNew().run(() -> provision(owner));
			ready.add(owner);
		}
	}

	private void provision(String owner)
	{
		Profile p = profiles.findById(owner);
		if (p == null)
		{
			p = newProfile(owner);
			for (EntitySettings s : seed.read("settings", EntitySettings.class))
			{
				s.userId = owner;
				settings.persist(s);
			}
			Log.infof("Set up sample data for a new user");
		}
		// Collections added after the user signed up get their samples once.
		for (var c : collections.all())
		{
			if (p.seeded.contains(c.id())) continue;
			seed.insert(c, owner, p.defaultBrandId);
			p.seeded.add(c.id());
		}
	}

	private Profile newProfile(String owner)
	{
		Brand b = new Brand();
		b.userId = owner;
		b.id = Brand.FIRST_ID;
		b.createdAt = Instant.now();
		b.name = sample.name();
		var a = sample.address();
		b.company = a.company().orElse(null);
		b.street = a.street().orElse(null);
		b.houseNumber = a.houseNumber().orElse(null);
		b.postalCode = a.postalCode().orElse(null);
		b.city = a.city().orElse(null);
		b.region = a.region().orElse(null);
		b.country = a.country();
		b.logo = seed.bytes("logo.svg");
		b.logoType = "image/svg+xml";
		b.logoUpdatedAt = b.createdAt;
		brands.persist(b);
		// A second identity, on the sample cases, shows that labels can differ.
		int position = 1;
		for (Brand more : seed.read("brands", Brand.class))
		{
			more.userId = owner;
			more.createdAt = b.createdAt.plusMillis(position++);
			more.logo = seed.bytes("logo-" + more.id + ".svg");
			more.logoType = "image/svg+xml";
			more.logoUpdatedAt = more.createdAt;
			brands.persist(more);
		}
		Profile p = new Profile();
		p.userId = owner;
		p.defaultBrandId = b.id;
		profiles.persist(p);
		return p;
	}
}
