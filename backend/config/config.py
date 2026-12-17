from dotenv import load_dotenv
import os

load_dotenv()


class Settings:
    APP_NAME = os.getenv("APP_NAME")
    HF_TOKEN = os.getenv("HF_TOKEN")

    NEO4J_URI = os.getenv("NEO4J_URI")
    NEO4J_USERNAME = os.getenv("NEO4J_USERNAME")
    NEO4J_PASSWORD = os.getenv("NEO4J_PASSWORD")
    NEO4J_CA_BUNDLE = os.getenv("NEO4J_CA_BUNDLE")

    CHEMBL_API_URL = os.getenv("CHEMBL_API_URL")
    UNICHEM_API_URL = os.getenv("UNICHEM_API_URL")
    EUROPEPMC_API_URL = os.getenv("EUROPEPMC_API_URL")
    UNIPROT_API_URL = os.getenv("UNIPROT_API_URL")
    RXNORM_API_URL = os.getenv("RXNORM_API_URL")
    RXCLASS_API_URL = os.getenv("RXCLASS_API_URL")
    MESH_RDF_API_URL = os.getenv("MESH_RDF_API_URL")

    # Qdrant can run locally during development or remotely on Qdrant Cloud.
    QDRANT_URL = os.getenv("QDRANT_URL")
    QDRANT_API_KEY = os.getenv("QDRANT_API_KEY")
    
    OPENAI_WRAPPER_API_KEY = os.getenv("OPENAI_WRAPPER_API_KEY")
    OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
    OPENAI_MODEL = os.getenv("OPENAI_MODEL")

    SUPABASE_URL = os.getenv("SUPABASE_URL")
    SUPABASE_PUBLISHABLE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY")
    SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY")
    SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY")
    SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    
settings = Settings() 
