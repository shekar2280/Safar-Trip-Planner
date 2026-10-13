import math

def haversine_distance(lat1, lon1, lat2, lon2):
    """
    Calculate the great circle distance between two points 
    on the earth (specified in decimal degrees) in km
    """
    if lat1 is None or lon1 is None or lat2 is None or lon2 is None:
        return float('inf')

    lon1, lat1, lon2, lat2 = map(math.radians, [lon1, lat1, lon2, lat2])
    dlon = lon2 - lon1 
    dlat = lat2 - lat1 
    a = math.sin(dlat/2)**2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon/2)**2
    c = 2 * math.asin(math.sqrt(a)) 
    r = 6371 # Radius of earth in kilometers.
    return c * r

def add_interacted_location(user, location_name, request_lat, request_lon, db):
    """
    Adds the interacted location to the user's interacted_locations JSON list.
    """
    loc_data = {
        "location_name": location_name,
        "lat": request_lat,
        "lon": request_lon
    }
    
    interacted = user.interacted_locations or []
    
    for loc in interacted:
        if loc.get("location_name") == location_name:
            return
            
    interacted.append(loc_data)
    user.interacted_locations = list(interacted)
