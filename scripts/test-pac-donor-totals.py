# python3 scripts/test-pac-donor-totals.py
# Importer netting rules. No database and no download.

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from pac_donor_totals import add_gift, election_cycle, finalized_bucket, include_pas2_row, signed_amount


def row(trans_type="24K", amount="100", memo=""):
    fields = [""] * 22
    fields[0] = "C00000001"
    fields[5] = trans_type
    fields[14] = str(amount)
    fields[16] = "H6OK04133"
    fields[19] = memo
    return fields


def net(rows):
    bucket = {"total": 0, "count": 0, "outside": 0, "direct": 0, "party": 0}
    for item in rows:
        if not include_pas2_row(item):
            continue
        add_gift(bucket, item[5], signed_amount(item[5], item[14]))
    return finalized_bucket(bucket)


def main():
    assert include_pas2_row(row(memo="X", amount="5000")) is False
    assert signed_amount("22Z", "400") == -400
    refunded = net([row(amount="1000"), row(amount="-250"), row("22Z", "100"), row(amount="9000", memo="X")])
    assert refunded["total"] == 650
    assert refunded["count"] == 1
    reversed_gift = net([row(amount="80"), row(amount="-80")])
    assert reversed_gift["total"] == 0
    winred = [row(amount="25") for _ in range(40)] + [row(amount="-5") for _ in range(40)] + [row(amount="25", memo="X") for _ in range(10)]
    conduit = net(winred)
    assert conduit["total"] == 800
    assert conduit["count"] == 40
    assert election_cycle("G2024", "2026") == "2024"
    assert election_cycle("", "2026") == "2026"
    split = {"total": 0, "count": 0, "outside": 0, "direct": 0, "party": 0}
    add_gift(split, "24E", 100)
    add_gift(split, "24K", -40)
    floored = finalized_bucket(split)
    assert floored["outside"] == 100
    assert floored["direct"] == 0
    assert floored["total"] == 100
    print("pac donor total python tests passed")


if __name__ == "__main__":
    main()
