package net.herhoffer.labeleur.brand;

import java.util.List;

import io.quarkus.hibernate.orm.panache.PanacheRepositoryBase;
import io.quarkus.panache.common.Sort;
import jakarta.enterprise.context.ApplicationScoped;
import net.herhoffer.labeleur.account.OwnedKey;

@ApplicationScoped
public class BrandRepository implements PanacheRepositoryBase<Brand, OwnedKey>
{

	/** An account's brands, in the order they were added. */
	public List<Brand> of(String owner)
	{
		return list("userId", Sort.by("createdAt").and("id"), owner);
	}

	/**
	 * The brand new records get, which also names the organisation in
	 * invitations; {@code null} for an account not set up yet.
	 */
	public Brand defaultOf(String owner)
	{
		return find("userId = ?1 and id = (select p.defaultBrandId from Profile p where p.userId = ?1)", owner).firstResult();
	}

	/** Whether the account has this brand, without loading its logo. */
	public boolean exists(String owner, String id)
	{
		return count("userId = ?1 and id = ?2", owner, id) > 0;
	}
}
